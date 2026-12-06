export type UserType = 'school' | 'community-partner';

export interface AvailabilitySlot {
  day: string;
  slots: string[];
}

export interface User {
  id: string;
  name: string;
  type: UserType;
  email: string;
  avatar?: string;
  location?: string;
  contactName?: string;
  contactPerson?: string;
  contactRole?: string;
  role?: string;
  phone?: string;
  about?: string;
  communityOrgType?: string;
  communityOrgTypeOther?: string;
  ein?: string;
  state?: string;
  availability?: AvailabilitySlot[];
  dropOffLocation?: string;
  dropOffDetails?: string;
  teamEmails?: string[];
  needDropOffAssistance?: boolean;
  allowAvailabilityView?: boolean;
  profileAnswers?: Record<string, string | string[]>;
  setupCompletedAt?: string;
  setupSkippedAt?: string;
}

export interface SchoolResourceRequest {
  id?: string;
  submittedAt?: string;
  schoolName: string;
  contactName: string;
  contactRole: string;
  email: string;
  phone: string;
  state: string;
  requestScope: 'district' | 'school';
  districtSchoolsCount?: number;
  districtStudentsCount?: number;
  schoolStudentsCount?: number;
  expectedStudentsInNeed: number;
  selectedCategories: string[];
  backpacks?: {
    gradeBands: string[];
    solidQty: number;
    clearQty: number;
    mandateStatus?: string;
  };
  schoolSupplies?: {
    packagedKits: boolean;
    kitPackagingPreference?: string;
    items: { [itemName: string]: number };
    deliveryMethod?: string;
  };
  hygiene?: {
    items: { [itemName: string]: number };
    sprayDeodorant?: boolean;
    stickDeodorant?: boolean;
    pads?: boolean;
    tampons?: boolean;
    gradeBands: string[];
  };
  cleaning?: {
    items: { [itemName: string]: number };
  };
  clothing?: {
    garmentTypes: string[];
    kidsSizes: string[];
    adultSizes: string[];
    shoeSizes: string[];
  };
  food?: {
    categories: string[];
    snacks: string[];
    nonperishables: string[];
    frozen: string[];
  };
  enrichment?: {
    timeForKids: boolean;
    whatSparksYouWorkshop: boolean;
    stemKits: boolean;
    notes?: string;
  };
  logistics?: {
    method: string;
    eventDate?: string;
    specialInstructions?: string;
  };
}

// --- Itemized supply requests (src/data/requestCatalog.ts, src/lib/requestItems.ts) ---

// The answer to a tick-the-options follow-up question.
export interface RequestAnswer {
  questionId: string;
  question: string;
  values: string[];
}

// The answer to a free-text follow-up.
export interface RequestDetail {
  fieldId: string;
  label: string;
  value: string;
}

// One selected node of the request, nested as picked: category → subtype →
// sub-subtype. Final types carry the quantity; any level can carry answers.
export interface RequestTreeNode {
  id: string;
  label: string;
  quantity: number | null;   // set on final types only
  unit: string | null;
  answers: RequestAnswer[];
  details: RequestDetail[];
  children: RequestTreeNode[];
}

// One final type flattened out of the tree, for lists and totals.
export interface RequestLineItem {
  categoryId: string;
  categoryLabel: string;
  pathIds: string[];      // below the category, e.g. ['notebooks', 'wide-ruled', 'spiral']
  pathLabels: string[];   // e.g. ['Notebooks', 'Wide-ruled', 'Spiral']
  label: string;          // e.g. "Notebooks › Wide-ruled › Spiral"
  quantity: number | null; // null for description-only entries ("Other")
  unit: string | null;
  answers: RequestAnswer[];
  details: RequestDetail[];
}

// A line item on a community partner's supply offer (src/Requests.tsx).
export interface OfferedItem {
  item: string;
  quantity: number;
}

export interface ConnectionRequest {
  id: string;
  // 'request': a school asking for supplies. 'offer': a community partner
  // posting supplies it has available. Older documents have no kind and are
  // treated as requests.
  kind?: 'request' | 'offer';
  fromId: string;
  fromName: string;
  fromAvatar: string;
  type: 'received' | 'sent';
  status: 'pending' | 'approved' | 'denied';
  item: string;
  quantity: number;
  distance: string;
  timeAgo: string;
  timestamp: number; // Added for sorting
  postedAt?: string;
  availableUntil?: string;
  description?: string;
  availability?: AvailabilitySlot[];
  isNew?: boolean;
  schoolRequestData?: SchoolResourceRequest;
  offeredItems?: OfferedItem[];
  // Itemized supply request (newer requests from the Search page form).
  requestItems?: RequestLineItem[];
  requestTree?: RequestTreeNode[];
  requestCategoryIds?: string[];
  respondedAt?: number; // when the request was approved/denied
  isBroadcast?: boolean; // open to every school/partner rather than addressed to one
}

// A LinkedIn-style connection between two organizations (src/lib/connections.ts),
// as seen by the signed-in user. Not to be confused with ConnectionRequest,
// which is a resource/supply request.
export interface Connection {
  id: string;
  partnerUid: string;
  partnerName: string;
  partnerAvatar?: string;
  partnerType?: UserType;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
  source: 'search' | 'request';
  timestamp: number;
}

export interface Organization {
  uid: string;
  name: string;
  type: UserType;
  avatar?: string;
  location?: string;
}

export interface Document {
  id: string;
  title: string;
  fromName: string;
  toName: string;
  status: 'pending' | 'signed';
  dueDate?: string;
  signedDate?: string;
  timeAgo: string;
  itemDescription: string;
}

export interface Message {
  id: string;
  senderId: string;
  text: string;
  timestamp: string;
  isSuggestedTime?: boolean;
  suggestedTimes?: string[];
  confirmedTime?: string;
  meetingNote?: string;
}

export interface Chat {
  id: string;
  participantName: string;
  participantTitle: string;
  participantAvatar?: string;
  participantUid?: string; // uid of the other participant, once backed by Firestore
  lastMessage?: string;
  timeAgo: string;
  lastMessageTimestamp?: number;
  unreadCount?: number;
  messages?: Message[];
  isRecentlyApproved?: boolean;
}
