import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '@/api/client';
import { Button, Input, Label } from '@/components/ui';
import { LabSphereLogo } from '@/components/shared/BrandMark';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setResultMsg(res.data.data.message);
      if (res.data.data.devResetToken) {
        toast.info(`Development reset token generated: ${res.data.data.devResetToken.slice(0, 12)}...`);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#D8D5D0] p-6">
      <div className="w-full max-w-md rounded-[16px] border border-[#C8C4BE] bg-[#F8F4EF] p-8 shadow-elevated animate-scale-in">
        <div className="flex items-center gap-2.5 mb-5">
          <LabSphereLogo size={34} />
          <span className="font-display font-bold text-[#363B43]">LabSphere</span>
        </div>
        <h1 className="font-display text-xl font-semibold text-[#363B43]">Forgot Password</h1>
        <p className="mt-1 text-xs text-[#62666D]">
          Enter your institutional email address to request a password reset link.
        </p>
        {resultMsg ? (
          <div className="mt-5 rounded-[10px] border border-[#B8D1BE] bg-[#DDE9DF] p-4 text-xs text-[#3F7652]">
            {resultMsg}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div>
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@labsphere.edu.in" />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Request Reset'}
            </Button>
          </form>
        )}
        <div className="mt-5 text-center text-xs">
          <Link to="/login" className="text-[#363B43] hover:underline font-medium">Back to Sign In</Link>
        </div>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      toast.success('Password reset successfully. You may now sign in.');
      setToken('');
      setNewPassword('');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#D8D5D0] p-6">
      <div className="w-full max-w-md rounded-[16px] border border-[#C8C4BE] bg-[#F8F4EF] p-8 shadow-elevated animate-scale-in">
        <div className="flex items-center gap-2.5 mb-5">
          <LabSphereLogo size={34} />
          <span className="font-display font-bold text-[#363B43]">LabSphere</span>
        </div>
        <h1 className="font-display text-xl font-semibold text-[#363B43]">Reset Password</h1>
        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <div><Label htmlFor="token">Reset Token</Label><Input id="token" required value={token} onChange={(e) => setToken(e.target.value)} /></div>
          <div><Label htmlFor="newPassword">New Password</Label><Input id="newPassword" type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
          <Button type="submit" className="w-full" disabled={submitting}>{submitting ? 'Updating...' : 'Reset Password'}</Button>
        </form>
        <div className="mt-5 text-center text-xs">
          <Link to="/login" className="text-[#363B43] hover:underline font-medium">Back to Sign In</Link>
        </div>
      </div>
    </div>
  );
}
