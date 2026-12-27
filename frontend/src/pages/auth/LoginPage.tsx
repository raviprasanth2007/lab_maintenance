import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Lock, ShieldCheck, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { getApiErrorMessage } from '@/api/client';
import { getHomeRoute } from '@/types/auth';
import { Button, Input, Label } from '@/components/ui';
import { LabSphereLogo } from '@/components/shared/BrandMark';

const loginSchema = z.object({
  identifier: z.string().min(2, 'Enter your email address or employee ID'),
  password: z.string().min(1, 'Enter your password'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [showPwd, setShowPwd] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginForm) => {
    try {
      const user = await login(values.identifier, values.password);
      toast.success(`Welcome back, ${user.fullName}`);
      if (user.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else {
        navigate(getHomeRoute(user), { replace: true });
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Invalid credentials'));
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F1EBE4]">
      {/* Left: Storm Grey Branding Section */}
      <div className="relative hidden lg:flex lg:w-[49%] flex-col justify-between overflow-hidden bg-[#363B43] p-12 text-[#F1EBE4]">
        <div className="absolute inset-0 bg-sci-pattern opacity-80" />
        <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E6A375]" />

        <div className="relative z-10 flex items-center gap-3.5 animate-fade-in">
          <LabSphereLogo size={42} />
          <div>
            <div className="font-display text-xl font-bold tracking-tight leading-tight text-[#F1EBE4]">
              LabSphere
            </div>
            <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#B9BDC3]">
              Laboratory Inventory Portal
            </div>
          </div>
        </div>

        {/* Custom Scientific Vector Artwork & Tagline */}
        <div className="relative z-10 space-y-6 animate-fade-in-up max-w-lg">
          <svg
            viewBox="0 0 380 148"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full max-w-[340px]"
            aria-hidden="true"
          >
            <circle cx="94" cy="74" r="56" stroke="#B9BDC3" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="4 4" />
            <circle cx="94" cy="74" r="38" stroke="#E6A375" strokeOpacity="0.38" strokeWidth="1.2" />
            <path d="M168 74H352" stroke="#B9BDC3" strokeOpacity="0.18" strokeWidth="1" />
            <path d="M168 42H296" stroke="#E6A375" strokeOpacity="0.35" strokeWidth="1" />
            <path d="M168 106H268" stroke="#B9BDC3" strokeOpacity="0.24" strokeWidth="1" />
            <path
              d="M84 44H104M88 44V63L71 92C69.2 95.1 71.4 99 75 99H113C116.6 99 118.8 95.1 117 92L100 63V44"
              stroke="#F1EBE4"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M77 83H111L115.5 91.5C116.3 93.2 115.1 95 113.2 95H74.8C72.9 95 71.7 93.2 72.5 91.5L77 83Z" fill="#E6A375" />
            <circle cx="98" cy="54" r="2.2" fill="#E6A375" />
            <circle cx="88" cy="74" r="2" fill="#F1EBE4" />
            <rect x="190" y="34" width="66" height="16" rx="4" fill="#454B54" stroke="#B9BDC3" strokeOpacity="0.3" />
            <rect x="190" y="66" width="124" height="16" rx="4" fill="#454B54" stroke="#E6A375" strokeOpacity="0.45" />
            <rect x="190" y="98" width="90" height="16" rx="4" fill="#454B54" stroke="#B9BDC3" strokeOpacity="0.28" />
            <circle cx="296" cy="42" r="3.5" fill="#E6A375" />
            <circle cx="352" cy="74" r="3.5" fill="#F1EBE4" />
            <circle cx="268" cy="106" r="3" fill="#B9BDC3" />
            <circle cx="168" cy="74" r="3" fill="#E6A375" />
          </svg>

          <div className="space-y-3">
            <div className="h-[2px] w-10 rounded-full bg-[#E6A375]" />
            <h1 className="font-display text-[36px] font-semibold tracking-[-0.03em] leading-[1.14] text-[#F1EBE4]">
              Organize Materials. Empower Laboratories.
            </h1>
            <p className="text-[14px] text-[#D8D5D0] leading-relaxed max-w-md">
              A calm, authoritative workspace for monitoring laboratory equipment, reporting
              damage or missing items, and streamlining material requests across AI&amp;DS, CSE,
              Physics, and Chemistry laboratories.
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-[#454B54] pt-5 text-xs text-[#B9BDC3]">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#E6A375] shrink-0" />
            Strict role-based access &amp; isolated laboratory data
          </span>
          <span className="hidden xl:inline font-mono text-[10px] tracking-wider text-[#B9BDC3]">
            MYSQL 8 · PRISMA
          </span>
        </div>
      </div>

      {/* Right: Soft Linen Authentication Section */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10 bg-[#D8D5D0]">
        <div className="w-full max-w-[424px] animate-scale-in">
          <div className="rounded-[16px] border border-[#C8C4BE] bg-[#F8F4EF] p-8 sm:p-9 shadow-elevated">
            <div className="mb-7">
              <div className="flex items-center gap-2.5 lg:hidden mb-5">
                <LabSphereLogo size={34} />
                <span className="font-display text-lg font-bold text-[#363B43]">LabSphere</span>
              </div>
              <div className="h-[2px] w-8 rounded-full bg-[#E6A375] mb-3" />
              <h2 className="font-display text-[26px] font-semibold tracking-[-0.025em] text-[#363B43]">
                Welcome back
              </h2>
              <p className="mt-1 text-[14px] text-[#62666D]">
                Sign in with your institutional email address or employee ID.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div>
                <Label htmlFor="identifier">Email or Employee ID</Label>
                <Input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your email or employee ID"
                  {...register('identifier')}
                />
                {errors.identifier && (
                  <p className="mt-1.5 text-xs text-[#A74444]">{errors.identifier.message}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <Label htmlFor="password" className="mb-0">
                    Password
                  </Label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[#62666D] hover:text-[#363B43] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#62666D] transition-colors hover:text-[#363B43]"
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1.5 text-xs text-[#A74444]">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" size="lg" className="w-full mt-2 group" disabled={isSubmitting}>
                <Lock className="h-4 w-4" />
                <span>{isSubmitting ? 'Signing in...' : 'Sign In'}</span>
                {!isSubmitting && (
                  <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                )}
              </Button>
            </form>
          </div>

          <p className="mt-5 text-center text-[11px] text-[#62666D]">
            Your authenticated account automatically determines your role and assigned laboratory.
          </p>
        </div>
      </div>
    </div>
  );
}
