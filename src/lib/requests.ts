// Firestore-backed storage for connection/supply requests (sent & received).
// Backs the "Requests Management" screen (src/Requests.tsx) as well as the
// quick-approve actions on the Dashboard.
//
// Firestore schema — collection "requests":
//   fromUid:      string            uid of the requester
//   fromName:     string            display name of the requester
//   fromAvatar:   string            avatar URL of the requester
//   toUid:        string | null     uid of the specific recipient, or null to
//                                   broadcast the request to every partner
//   toName:       string | null     display name of the recipient (if any)
//   toAvatar:     string | null     avatar URL of the recipient (if any)
//   item:         string            one-line summary, e.g. "Backpacks (2 items); Food (3 items)"
//   quantity:     number            total units across every line item
//   requestItems: RequestLineItem[] | null   one entry per final type picked in the
//                                   itemized request form: category, subtype path
//                                   (ids + labels), quantity + unit, and any
//                                   follow-up answers/details for that item
//   requestTree:  RequestTreeNode[] | null   the same picks nested as chosen
//                                   (category → subtype → sub-subtype), including
//                                   answers/details given at every level, e.g. the
//                                   age groups on a category or the material on T-shirts
//   requestCategoryIds: string[]    catalog ids of the categories in the request
//                                   (src/data/requestCatalog.ts), for array-contains
//                                   queries; [] on older documents and offers
//   distance:     string
//   description:  string
//   availability: AvailabilitySlot[] | null
//   schoolRequestData: SchoolResourceRequest | null   resource manifest (categories,
//                                   items, grade bands, logistics) attached by the
//                                   Search page's supply request form
//   kind:         'request' | 'offer'   a school asking for supplies, or a community
//                                   partner posting supplies it has available
//                                   (missing on older documents = 'request')
//   offeredItems: { item, quantity }[] | null   line items on an offer
//   fromUserType: 'school' | 'community-partner' | null
//   availableUntil: string | null   optional end date on an offer (YYYY-MM-DD)
//   status:       'pending' | 'approved' | 'denied'
//   createdAt:    Timestamp (serverTimestamp)
//   updatedAt:    Timestamp (serverTimestamp)
//
// "Sent" vs "received" not stored, derived per-viewer from fromUid. Broadcast
// requests go to community partners and broadcast offers go to schools.

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  AvailabilitySlot,
  ConnectionRequest,
  OfferedItem,
  RequestLineItem,
  RequestTreeNode,
  SchoolResourceRequest,
  UserType,
} from '../types';

const REQUESTS_COLLECTION = 'requests';

export interface NewRequestInput {
  fromUid: string;
  fromName: string;
  fromAvatar: string;
  toUid: string | null;
  toName?: string | null;
  toAvatar?: string | null;
  item: string;
  quantity: number;
  distance?: string;
  description?: string;
  availability?: AvailabilitySlot[];
  schoolRequestData?: SchoolResourceRequest;
  kind?: 'request' | 'offer';
  offeredItems?: OfferedItem[];
  fromUserType?: UserType;
  availableUntil?: string;
  requestItems?: RequestLineItem[];
  requestTree?: RequestTreeNode[];
  requestCategoryIds?: string[];
}

// JSON round-trip drops undefined optional fields, which Firestore rejects.
const firestoreSafe = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

/** Short relative time ("Just now", "5 mins ago", "3 days ago") for request cards. */
export function formatTimeAgo(timestamp: number): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function toConnectionRequest(id: string, data: DocumentData, viewerUid: string): ConnectionRequest {
  const isSent = data.fromUid === viewerUid;
  const timestamp = data.createdAt?.toMillis?.() ?? Date.now();
  return {
    id,
    fromId: isSent ? (data.toUid ?? 'everyone') : data.fromUid,
    fromName: isSent ? (data.toName ?? 'Everyone') : data.fromName,
    fromAvatar: isSent ? (data.toAvatar ?? data.fromAvatar) : data.fromAvatar,
    type: isSent ? 'sent' : 'received',
    status: data.status,
    item: data.item,
    quantity: data.quantity,
    distance: data.distance ?? 'N/A',
    timeAgo: formatTimeAgo(timestamp),
    timestamp,
    description: data.description ?? undefined,
    availability: data.availability ?? undefined,
    isNew: data.status === 'pending' && !isSent,
    schoolRequestData: data.schoolRequestData ?? undefined,
    kind: data.kind === 'offer' ? 'offer' : 'request',
    offeredItems: data.offeredItems ?? undefined,
    requestItems: data.requestItems ?? undefined,
    requestTree: data.requestTree ?? undefined,
    requestCategoryIds: data.requestCategoryIds ?? undefined,
    respondedAt: data.status !== 'pending' ? data.updatedAt?.toMillis?.() : undefined,
    isBroadcast: data.toUid === null,
    availableUntil: data.availableUntil ?? undefined,
  };
}

/**
 * Subscribes to every request the given uid can see: requests they sent,
 * requests addressed directly to them, and open broadcasts (toUid == null)
 * meant for their organization type — school requests for community
 * partners, community partner offers for schools. Calls `onChange` with the
 * merged, sorted list every time any of the underlying queries update.
 */
export function subscribeToRequests(
  uid: string,
  userType: UserType,
  onChange: (requests: ConnectionRequest[]) => void
): Unsubscribe {
  // One map per query, merged on emit: a claimed broadcast leaves the
  // broadcast query and joins the received query, and those two snapshots
  // can arrive in either order. Merging the broadcast map first lets the
  // up-to-date sent/received copy win while a stale broadcast copy lingers.
  const resultsByQuery: Map<string, ConnectionRequest>[] = [];

  const emit = () => {
    const merged = new Map<string, ConnectionRequest>();
    [...resultsByQuery].reverse().forEach((results) => results.forEach((request, id) => merged.set(id, request)));
    onChange(Array.from(merged.values()).sort((a, b) => b.timestamp - a.timestamp));
  };

  const attach = (q: Query<DocumentData>) => {
    const results = new Map<string, ConnectionRequest>();
    resultsByQuery.push(results);
    return onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'removed') {
          results.delete(change.doc.id);
          return;
        }
        const data = change.doc.data();
        // A broadcast request the viewer sent themselves is already
        // covered by the "sent" query below — skip the duplicate.
        if (data.toUid === null && data.fromUid === uid) return;
        // Skip broadcasts meant for the other organization type, e.g. one
        // school's open request showing up for another school.
        if (data.toUid === null) {
          const audience: UserType = data.kind === 'offer' ? 'school' : 'community-partner';
          if (audience !== userType) return;
        }
        results.set(change.doc.id, toConnectionRequest(change.doc.id, data, uid));
      });
      emit();
    });
  };

  const sentQuery = query(collection(db, REQUESTS_COLLECTION), where('fromUid', '==', uid));
  const receivedQuery = query(collection(db, REQUESTS_COLLECTION), where('toUid', '==', uid));
  const broadcastQuery = query(collection(db, REQUESTS_COLLECTION), where('toUid', '==', null));

  const unsubscribes = [attach(sentQuery), attach(receivedQuery), attach(broadcastQuery)];
  return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
}

/** Creates a new request document (a "sent" request from the caller's perspective). */
export async function createRequest(input: NewRequestInput): Promise<string> {
  const ref = await addDoc(collection(db, REQUESTS_COLLECTION), {
    fromUid: input.fromUid,
    fromName: input.fromName,
    fromAvatar: input.fromAvatar,
    toUid: input.toUid ?? null,
    toName: input.toName ?? null,
    toAvatar: input.toAvatar ?? null,
    item: input.item,
    quantity: input.quantity,
    distance: input.distance ?? 'N/A',
    description: input.description ?? '',
    availability: input.availability ?? null,
    schoolRequestData: input.schoolRequestData ? firestoreSafe(input.schoolRequestData) : null,
    requestItems: input.requestItems ? firestoreSafe(input.requestItems) : null,
    requestTree: input.requestTree ? firestoreSafe(input.requestTree) : null,
    requestCategoryIds: input.requestCategoryIds ?? [],
    kind: input.kind ?? 'request',
    offeredItems: input.offeredItems ?? null,
    fromUserType: input.fromUserType ?? null,
    availableUntil: input.availableUntil ?? null,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

/**
 * Approves or denies a request. `respondingUid`/`respondingName`/`respondingAvatar`
 * should be supplied when claiming a broadcast (toUid == null) request, so the
 * request becomes attributed to whoever acted on it.
 */
export async function respondToRequest(
  requestId: string,
  status: 'approved' | 'denied',
  claim?: { uid: string; name: string; avatar: string }
): Promise<void> {
  const update: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
  if (claim) {
    update.toUid = claim.uid;
    update.toName = claim.name;
    update.toAvatar = claim.avatar;
  }
  await updateDoc(doc(db, REQUESTS_COLLECTION, requestId), update);
}

/** Cancels a request the current user sent (only the sender is allowed to, per firestore.rules). */
export async function cancelRequest(requestId: string): Promise<void> {
  await deleteDoc(doc(db, REQUESTS_COLLECTION, requestId));
}

export interface SchoolSentRequest {
  id?: string;
  userId: string;
  fromName: string;
  communityPartner: string;
  communityPartnerId?: string;
  item: string;
  quantity: number;
  additionalDetails?: string;
  requestItems?: RequestLineItem[];
  timestamp?: number;
}

export async function recordSchoolSentRequest(data: SchoolSentRequest): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'requests-sent'), {
      ...firestoreSafe(data),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    console.warn('Could not record sent request to requests-sent:', err);
    return 'local-' + Date.now();
  }
}

export function subscribeToSchoolSentRequests(
  userId: string,
  onChange: (requests: SchoolSentRequest[]) => void
): Unsubscribe {
  try {
    const q = query(collection(db, 'requests-sent'), where('userId', '==', userId));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SchoolSentRequest, 'id'>),
        }));
        onChange(list);
      },
      (err) => {
        console.warn('Could not subscribe to school sent requests:', err);
        onChange([]);
      }
    );
  } catch (err) {
    console.warn('Could not setup school sent requests subscription:', err);
    onChange([]);
    return () => {};
  }
}

