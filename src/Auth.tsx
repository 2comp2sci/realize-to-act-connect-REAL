import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Eye, EyeOff, Check, ArrowRight, ArrowLeft,
  School, Heart, X, AlertTriangle, Sparkles,
  Building2, ShieldCheck, FileText, ChevronDown
} from 'lucide-react';
import { cn } from './lib/utils';
import { UserType } from './types';
import { COMMUNITY_ORG_TYPES, formatEinInput } from './lib/profileFields';
import AuthCarousel from './components/AuthCarousel';
import { auth, db, googleProvider, microsoftProvider } from './lib/firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';

interface AuthProps {
  onLogin: (type: UserType, uid: string) => void;
  // Bracket a sign-in attempt so App.tsx waits for onLogin instead of loading
  // the Firebase user as soon as the sign-in itself succeeds.
  onLoginStart: () => void;
  onLoginAbort: () => void;
}

const typeLabel = (type: UserType) => (type === 'school' ? 'School District' : 'Community Partner');

// Convert Firebase error codes to friendly messages
const getFriendlyError = (code: string) => {
  switch (code) {
    case 'auth/user-not-found': return 'No account found with this email.';
    case 'auth/wrong-password': return 'Incorrect password. Please try again.';
    case 'auth/email-already-in-use': return 'An account with this email already exists.';
    case 'auth/invalid-email': return 'Please enter a valid email address.';
    case 'auth/weak-password': return 'Password must be at least 8 characters.';
    case 'auth/popup-closed-by-user': return 'Sign in was cancelled.';
    case 'auth/popup-blocked': return 'Please allow popups for this site to connect your account.';
    case 'auth/operation-not-allowed': return 'This sign-in method is not enabled yet. Please use email or Google.';
    case 'auth/invalid-credential': return 'Invalid email or password.';
    case 'auth/account-exists-with-different-credential': return 'An account with this email already exists. Sign in with the method you used originally.';
    case 'auth/unauthorized-domain': return 'Sign-in is not enabled for this domain yet. Please contact the Realize to Act team.';
    case 'auth/cancelled-popup-request': return 'Sign in was cancelled.';
    default: return 'Something went wrong. Please try again.';
  }
};

export default function Auth({ onLogin, onLoginStart, onLoginAbort }: AuthProps) {
  const [view, setView] = useState<'login' | 'signup' | 'reset'>('login');
  const [userType, setUserType] = useState<UserType>('community-partner');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  
  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [error, setError] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Signup form fields
  const [orgName, setOrgName] = useState('');
  const [communityOrgType, setCommunityOrgType] = useState<string>(COMMUNITY_ORG_TYPES[0]);
  const [communityOrgTypeOther, setCommunityOrgTypeOther] = useState('');
  const [ein, setEin] = useState('');
  const [missionStatement, setMissionStatement] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isScrolling, setIsScrolling] = useState(false);
  const scrollTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleScroll = () => {
    setIsScrolling(true);
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      setIsScrolling(false);
    }, 1000);
  };

  // Finishes a login for an existing account, refusing it (and signing back
  // out) when the account's type doesn't match the School District /
  // Community Partner toggle the user picked.
  const completeLogin = async (uid: string, savedType: UserType | undefined) => {
    if (savedType && savedType !== userType) {
      await signOut(auth);
      onLoginAbort();
      setError(`This account is registered as a ${typeLabel(savedType)}. Select "${typeLabel(savedType)}" above to log in.`);
      return;
    }
    onLogin(savedType ?? userType, uid);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setPasswordError('Please enter a password with at least 8 characters');
      return;
    }
    setPasswordError('');
    try {
      setIsAuthenticating(true);
      onLoginStart();
      const userCredential = await signInWithEmailAndPassword(auth, loginEmail, password);
      const userDoc = await getDoc(doc(db, 'users', userCredential.user.uid));
      await completeLogin(userCredential.user.uid, userDoc.exists() ? userDoc.data().userType : undefined);
    } catch (err: any) {
      onLoginAbort();
      setError(getFriendlyError(err.code));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (userType === 'community-partner') {
      if (communityOrgType === 'Nonprofit') {
        const einDigits = ein.replace(/\D/g, '');
        if (einDigits.length !== 9) {
          setError('Please enter a valid 9-digit EIN number (e.g. 12-3456789).');
          return;
        }
      }
      if (!missionStatement.trim()) {
        setError('Please enter your organization mission statement.');
        return;
      }
    }
    if (password.length < 8) {
      setPasswordError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }
    setPasswordError('');
    try {
      setIsAuthenticating(true);
      onLoginStart();
      const userCredential = await createUserWithEmailAndPassword(auth, signupEmail, password);
      const uid = userCredential.user.uid;
      const nowIso = new Date().toISOString();
      const userDocPayload: Record<string, unknown> = {
        uid,
        email: signupEmail,
        orgName,
        contactName,
        contactRole,
        phone,
        userType,
        createdAt: nowIso,
        termsAcceptedAt: nowIso,
      };
      if (userType === 'community-partner') {
        userDocPayload.communityOrgType = communityOrgType;
        userDocPayload.about = missionStatement.trim();
        if (communityOrgType === 'Nonprofit' && ein.trim()) {
          userDocPayload.ein = ein.trim();
        }
        if (communityOrgType === 'Other' && communityOrgTypeOther.trim()) {
          userDocPayload.communityOrgTypeOther = communityOrgTypeOther.trim();
        }
      }
      await setDoc(doc(db, 'users', uid), userDocPayload);
      await setDoc(doc(db, 'publicProfiles', uid), {
        uid,
        name: orgName,
        userType,
        avatar: null,
        ...(userType === 'community-partner' ? { communityOrgType } : {}),
        answers: userType === 'community-partner' && missionStatement.trim()
          ? { about: missionStatement.trim() }
          : {},
        updatedAt: serverTimestamp(),
      });
      onLogin(userType, uid);
    } catch (err: any) {
      onLoginAbort();
      setError(getFriendlyError(err.code));
    } finally {
      setIsAuthenticating(false);
    }
  };

  // Both providers must be enabled in Firebase Authentication (see src/lib/firebase.ts).
  const handleOAuth = async (provider: 'google' | 'microsoft') => {
    setError('');
    try {
      setIsAuthenticating(true);
      onLoginStart();
      const result = await signInWithPopup(auth, provider === 'google' ? googleProvider : microsoftProvider);
      const userRef = doc(db, 'users', result.user.uid);
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        await setDoc(userRef, {
          uid: result.user.uid,
          email: result.user.email,
          contactName: result.user.displayName,
          userType,
          createdAt: new Date().toISOString(),
          ...(agreed && { termsAcceptedAt: new Date().toISOString() })
        });
      }
      // A brand-new account was just created with the selected type above.
      await completeLogin(result.user.uid, userDoc.exists() ? userDoc.data().userType : undefined);
    } catch (err: any) {
      onLoginAbort();
      setError(getFriendlyError(err.code));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setIsAuthenticating(true);
      await sendPasswordResetEmail(auth, resetEmail);
      setResetSent(true);
    } catch (err: any) {
      setError(getFriendlyError(err.code));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const switchView = (next: 'login' | 'signup' | 'reset') => {
    setView(next);
    setError('');
    setPasswordError('');
    setResetSent(false);
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-white flex justify-center">
      <div className="w-full max-w-[1400px] flex flex-col lg:flex-row">
        {/* Left Side - Image Carousel */}
        <AuthCarousel />

        {/* Right Side - Auth Forms */}
        <div className="w-full lg:w-1/2 h-full flex flex-col justify-center items-center py-12">
          <div 
            onScroll={handleScroll}
            className={cn(
              "w-full max-w-[660px] lg:h-full lg:overflow-y-auto lg:pl-[40px] lg:pr-[32px] p-8 lg:p-0 custom-scrollbar scrollbar-auto-hide",
              isScrolling && "is-scrolling"
            )}
          >
            {/* Logo - Realize To Act (strictly sans-serif) */}
            <a 
              href="https://www.realizetoact.com" 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex flex-col items-start gap-0.5 mb-8 hover:opacity-80 transition-opacity group"
            >
              <span className="font-sans font-bold text-brand-primary tracking-tight text-xl">Realize to Act</span>
              <span className="text-[11px] text-slate-400 font-sans tracking-wide uppercase font-semibold">Bridging Resources & Education</span>
            </a>

            {/* Error Banner */}
            {error && (
              <div className="flex items-center gap-2 mb-6 p-3 bg-red-50 border border-red-200 rounded-[5px] text-red-600 text-sm">
                <AlertTriangle size={16} />
                {error}
              </div>
            )}

            <AnimatePresence mode="wait">
              {view === 'login' && (
                <motion.div
                  key="login"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <h1 className="text-3xl font-serif font-bold text-brand-dark mb-2">Welcome Back!</h1>
                  <p className="text-slate-500 mb-6">Choose your organization type and enter your credentials</p>

                  {/* User Type Toggle */}
                  <div className="flex p-1 bg-slate-100 rounded-[5px] mb-6">
                    <button
                      type="button"
                      onClick={() => setUserType('school')}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-[5px] text-sm font-medium transition-all",
                        userType === 'school' ? "bg-white shadow-none text-brand-primary font-bold" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      <School size={18} />
                      School District
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserType('community-partner')}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-[5px] text-sm font-medium transition-all",
                        userType === 'community-partner' ? "bg-white shadow-none text-brand-primary font-bold" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      <Heart size={18} />
                      Community Partner
                    </button>
                  </div>

                  <form onSubmit={handleLoginSubmit} className="space-y-5">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">Email Address*</label>
                      <input 
                        type="email" 
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder={userType === 'school' ? "user@schooldistrict.edu" : "user@communitypartner.org"}
                        className="w-full px-4 py-3 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all text-sm"
                        required
                      />
                    </div>
                    <div>
                      <div className="flex justify-between mb-2">
                        <label className="text-sm font-semibold text-slate-700">Password*</label>
                        <button 
                          type="button"
                          onClick={() => switchView('reset')}
                          className="text-sm font-medium text-brand-primary hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input 
                          type={showPassword ? "text" : "password"} 
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (e.target.value.length >= 8) setPasswordError('');
                          }}
                          placeholder="••••••••"
                          className={cn(
                            "w-full px-4 py-3 rounded-[5px] border focus:outline-none focus:ring-2 transition-all text-sm",
                            passwordError ? "border-red-300 focus:ring-red-100" : "border-slate-200 focus:ring-brand-primary/20 focus:border-brand-primary"
                          )}
                          required
                        />
                        <button 
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                        </button>
                      </div>
                      {passwordError && (
                        <div className="flex items-center gap-1.5 mt-2 text-red-500">
                          <AlertTriangle size={14} />
                          <span className="text-xs font-medium">{passwordError}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setAgreed(!agreed);
                          if (!agreed) setShowTerms(true);
                        }}
                        className={cn(
                          "w-5 h-5 rounded border flex items-center justify-center transition-all",
                          agreed ? "bg-brand-primary border-brand-primary" : "border-slate-300"
                        )}
                      >
                        {agreed && <Check size={14} className="text-white" />}
                      </button>
                      <span className="text-sm text-slate-600">
                        I agree to the <button type="button" onClick={() => setShowTerms(true)} className="text-brand-primary font-medium hover:underline">Terms & Privacy</button>
                      </span>
                    </div>

                    <button 
                      type="submit"
                      disabled={!agreed || isAuthenticating}
                      className={cn(
                        "w-full bg-brand-primary hover:bg-brand-dark text-white font-bold py-3.5 rounded-[5px] transition-all shadow-none flex items-center justify-center gap-2",
                        (!agreed || isAuthenticating) && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      <span>{isAuthenticating ? 'Logging in...' : 'Log In'}</span>
                      <ArrowRight size={16} />
                    </button>
                  </form>

                  <p className="text-center mt-6 text-slate-600 text-sm">
                    Don't have an account? <button onClick={() => switchView('signup')} className="text-brand-primary font-bold hover:underline">Sign Up</button>
                  </p>

                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200"></div></div>
                    <div className="relative flex justify-center text-xs uppercase"><span className="px-4 bg-white text-slate-400 font-medium">or continue with</span></div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button 
                      onClick={() => handleOAuth('google')}
                      disabled={isAuthenticating}
                      className="flex items-center justify-center gap-3 px-4 py-3 border border-slate-200 rounded-[5px] hover:bg-slate-50 transition-all font-medium text-slate-700 text-sm disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                      </svg>
                      Google
                    </button>
                    <button 
                      onClick={() => handleOAuth('microsoft')}
                      disabled={isAuthenticating}
                      className="flex items-center justify-center gap-3 px-4 py-3 border border-slate-200 rounded-[5px] hover:bg-slate-50 transition-all font-medium text-slate-700 text-sm disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 23 23">
                        <path fill="#F25022" d="M1 1h10v10H1z"/>
                        <path fill="#7FBA00" d="M12 1h10v10H12z"/>
                        <path fill="#00A4EF" d="M1 12h10v10H1z"/>
                        <path fill="#FFB900" d="M12 12h10v10H12z"/>
                      </svg>
                      Microsoft
                    </button>
                  </div>
                </motion.div>
              )}

              {view === 'signup' && (
                <motion.div
                  key="signup"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <h1 className="text-3xl font-serif font-bold text-brand-dark mb-2">Let's Get Started!</h1>
                  <p className="text-slate-500 mb-6 text-sm">Choose your organization type and enter your primary credentials.</p>

                  <div className="flex p-1 bg-slate-100 rounded-[5px] mb-6">
                    <button
                      type="button"
                      onClick={() => setUserType('school')}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-[5px] text-sm font-medium transition-all",
                        userType === 'school' ? "bg-white shadow-none text-brand-primary font-bold" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      <School size={18} />
                      School District
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserType('community-partner')}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-[5px] text-sm font-medium transition-all",
                        userType === 'community-partner' ? "bg-white shadow-none text-brand-primary font-bold" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      <Heart size={18} />
                      Community Partner
                    </button>
                  </div>

                  <form onSubmit={handleSignupSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                        {userType === 'school' ? 'School District Name*' : 'Organization Name*'}
                      </label>
                      <input 
                        type="text" 
                        required
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder={userType === 'school' ? "Midland Public Schools" : "Midland Community Action Group"} 
                        className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                      />
                    </div>

                    {userType === 'community-partner' && (
                      <>
                        <div>
                          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <Building2 size={14} className="text-brand-primary" />
                            <span>Type of Community Organization*</span>
                          </label>
                          <div className="relative">
                            <select
                              value={communityOrgType}
                              onChange={(e) => setCommunityOrgType(e.target.value)}
                              required
                              className="w-full px-4 py-2.5 pr-10 rounded-[5px] border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm text-slate-900 appearance-none cursor-pointer"
                            >
                              {COMMUNITY_ORG_TYPES.map((typeOption) => (
                                <option key={typeOption} value={typeOption}>
                                  {typeOption}
                                </option>
                              ))}
                            </select>
                            <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                          </div>
                        </div>

                        {communityOrgType === 'Other' && (
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                              Specify Organization Type
                            </label>
                            <input
                              type="text"
                              value={communityOrgTypeOther}
                              onChange={(e) => setCommunityOrgTypeOther(e.target.value)}
                              placeholder="e.g. Faith-Based Initiative, Civic Club"
                              className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm"
                            />
                          </div>
                        )}

                        {communityOrgType === 'Nonprofit' && (
                          <div className="p-4 rounded-[5px] border border-slate-200 bg-slate-50/40 space-y-2.5">
                            <div className="flex items-center gap-2">
                              <ShieldCheck size={16} className="text-brand-primary shrink-0" />
                              <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                                Nonprofit Registration
                              </span>
                            </div>
                            <div>
                              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                                EIN Number: {ein || '_____'} *
                              </label>
                              <input
                                type="text"
                                required
                                inputMode="numeric"
                                maxLength={10}
                                value={ein}
                                onChange={(e) => setEin(formatEinInput(e.target.value))}
                                placeholder="e.g. 12-3456789"
                                className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm"
                              />
                              <p className="text-xs text-slate-500 mt-1.5">
                                9-digit Employer Identification Number (Tax ID).
                              </p>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <FileText size={14} className="text-brand-primary" />
                            <span>Mission Statement*</span>
                          </label>
                          <textarea
                            rows={3}
                            required
                            value={missionStatement}
                            onChange={(e) => setMissionStatement(e.target.value)}
                            placeholder={
                              communityOrgType === 'Nonprofit'
                                ? "Describe your nonprofit's mission to support youth and share resources..."
                                : "Describe your organization's mission to support youth and share resources..."
                            }
                            className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm leading-relaxed"
                          />
                        </div>
                      </>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Contact Full Name*</label>
                        <input 
                          type="text" 
                          required
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Jane Doe" 
                          className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Your Role / Title</label>
                        <input 
                          type="text" 
                          value={contactRole}
                          onChange={(e) => setContactRole(e.target.value)}
                          placeholder={userType === 'school' ? "Principal / Counselor" : "Executive Director"} 
                          className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Work Email Address*</label>
                        <input 
                          type="email" 
                          required
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          placeholder={userType === 'school' ? "user@schooldistrict.edu" : "user@partner.org"} 
                          className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Phone Number</label>
                        <input 
                          type="tel" 
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="(555) 123-4567" 
                          className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Password*</label>
                        <input 
                          type="password" 
                          required
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (e.target.value.length >= 8) setPasswordError('');
                          }}
                          placeholder="Min 8 characters" 
                          className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Confirm Password*</label>
                        <input 
                          type="password" 
                          required
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (passwordError) setPasswordError('');
                          }}
                          placeholder="Re-enter password" 
                          className="w-full px-4 py-2.5 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                        />
                      </div>
                    </div>

                    {passwordError && (
                      <div className="flex items-center gap-1.5 text-red-500 text-xs font-medium">
                        <AlertTriangle size={14} />
                        <span>{passwordError}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 pt-2">
                      <button 
                        type="button" 
                        onClick={() => {
                          setAgreed(!agreed);
                          if (!agreed) setShowTerms(true);
                        }} 
                        className={cn("w-5 h-5 rounded border flex items-center justify-center transition-all", agreed ? "bg-brand-primary border-brand-primary" : "border-slate-300")}
                      >
                        {agreed && <Check size={14} className="text-white" />}
                      </button>
                      <span className="text-sm text-slate-600">I agree to the <button type="button" onClick={() => setShowTerms(true)} className="text-brand-primary font-medium hover:underline">Terms & Privacy</button></span>
                    </div>

                    <button 
                      type="submit" 
                      disabled={!agreed || isAuthenticating}
                      className={cn(
                        "w-full flex items-center justify-center gap-2 bg-brand-primary hover:bg-brand-dark text-white font-bold py-3.5 rounded-[5px] transition-all shadow-none mt-4",
                        (!agreed || isAuthenticating) && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      <span>{isAuthenticating ? 'Creating Account...' : 'Create Account & Continue'}</span>
                      <ArrowRight size={18} />
                    </button>
                  </form>

                  <p className="text-center mt-6 text-slate-600 text-sm">
                    Already have an account? <button onClick={() => switchView('login')} className="text-brand-primary font-bold hover:underline">Log In</button>
                  </p>
                </motion.div>
              )}

              {view === 'reset' && (
                <motion.div
                  key="reset"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <h1 className="text-3xl font-serif font-bold text-brand-dark mb-2">Password Reset</h1>
                  <p className="text-slate-500 mb-8">Provide the email address associated to your account to recover your password</p>
                  {resetSent ? (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-[5px] text-green-700 text-sm text-center">
                      Reset email sent! Check your inbox.
                    </div>
                  ) : (
                    <form onSubmit={handleResetSubmit} className="space-y-6">
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2">Email Address*</label>
                        <input 
                          type="email" 
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder={userType === 'school' ? "user@schooldistrict.edu" : "user@communitypartner.org"} 
                          className="w-full px-4 py-3 rounded-[5px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary text-sm" 
                          required 
                        />
                      </div>
                      <button type="submit" disabled={isAuthenticating} className="w-full bg-brand-primary hover:bg-brand-dark text-white font-bold py-3.5 rounded-[5px] transition-all shadow-none disabled:opacity-50">
                        {isAuthenticating ? 'Sending...' : 'Reset Password'}
                      </button>
                    </form>
                  )}
                  <button onClick={() => switchView('login')} className="w-full text-center mt-8 text-brand-primary font-bold hover:underline text-sm">Back to Log In</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Terms Modal */}
      <AnimatePresence>
        {showTerms && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowTerms(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white rounded-[5px] shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-xl font-bold text-brand-dark">
                  <span className="font-sans">Realize to Act</span> Terms & Privacy
                </h3>
                <button onClick={() => setShowTerms(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={24} />
                </button>
              </div>
              <div className="p-8 max-h-[60vh] overflow-y-auto text-slate-600 leading-relaxed text-sm">
                <div className="space-y-6">
                  <section>
                    <h4 className="font-bold text-brand-dark mb-2">1. Acceptance of Terms</h4>
                    <p>By accessing or using the Realize to Act platform, you agree to be bound by these Terms of Service. Our platform is designed to facilitate the exchange of resources between educational institutions and community partner organizations.</p>
                  </section>
                  
                  <section>
                    <h4 className="font-bold text-brand-dark mb-2">2. Organization Verification</h4>
                    <p>All users must represent a valid School District or registered 501(c)(3) Community Partner organization. We reserve the right to verify organization status and terminate accounts that provide false information.</p>
                  </section>

                  <section>
                    <h4 className="font-bold text-brand-dark mb-2">3. Resource Exchange</h4>
                    <p>Realize to Act acts as a facilitator. We do not own or guarantee the condition of resources listed. Organizations are responsible for coordinating the safe and legal transfer of all items.</p>
                  </section>

                  <section>
                    <h4 className="font-bold text-brand-dark mb-2">4. Privacy & Data</h4>
                    <p>We collect minimal data necessary to facilitate connections. Your contact information is only shared with organizations you explicitly choose to connect with. We never sell your data to third parties.</p>
                  </section>

                  <section>
                    <h4 className="font-bold text-brand-dark mb-2">5. Prohibited Conduct</h4>
                    <p>Users may not use the platform for commercial sales, personal gain, or the exchange of hazardous materials. Any misuse will result in immediate account suspension.</p>
                  </section>
                </div>
              </div>
              <div className="p-6 bg-slate-50 flex justify-end">
                <button 
                  onClick={() => setShowTerms(false)}
                  className="px-6 py-2.5 bg-brand-primary text-white rounded-[5px] font-bold text-sm hover:bg-brand-dark transition-all"
                >
                  I Understand & Agree
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
