import * as React from "react";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

interface CodeStepProps {
  title: string;
  target: string;
  length?: number;
  resendSeconds?: number;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  onBack: () => void;
}

const formatTime = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function CodeStep({
  title,
  target,
  length = 6,
  resendSeconds = 30,
  onVerify,
  onResend,
  onBack,
}: CodeStepProps) {
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [loading, setLoading] = React.useState(false);
  const [left, setLeft] = React.useState(resendSeconds);

  React.useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const submit = async (value: string) => {
    if (value.length !== length || loading) return;
    setLoading(true);
    setError(undefined);
    try {
      await onVerify(value);
    } catch (e) {
      setError((e as Error).message || "Invalid code. Please try again.");
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError(undefined);
    try {
      await onResend();
      setLeft(resendSeconds);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const ready = code.length === length;

  return (
    <div className="mt-5">
      <h2 className="text-[26px] font-bold leading-8 text-black">{title}</h2>

      <p className="mt-4 text-[15px] leading-5 text-[#5f5f5f]">
        We have sent a {length}-digit OTP to{" "}
        <span dir="ltr" className="inline-block">{target}</span>.
      </p>

      <button
        type="button"
        onClick={onBack}
        className="mt-3 block text-[15px] font-medium text-[#ff0a78] hover:underline"
      >
        Change number
      </button>

      <div dir="ltr" className="mt-8 flex justify-center">
        <InputOTP
          maxLength={length}
          value={code}
          onChange={setCode}
          onComplete={submit}
          disabled={loading}
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={!!error}
        >
          <InputOTPGroup className="gap-[15px]">
            {Array.from({ length }).map((_, i) => (
              <InputOTPSlot
                key={i}
                index={i}
                className="size-[50px] rounded-md border border-[#d4d4d4] text-lg shadow-none data-[active=true]:border-2 data-[active=true]:border-black data-[active=true]:ring-0"
              />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-center text-xs text-destructive">
          {error}
        </p>
      )}

      <Button
        type="button"
        onClick={() => submit(code)}
        disabled={!ready || loading}
        className="mt-6 h-[55px] w-full rounded-[4px] bg-[#FFCF06] text-base font-medium text-black hover:bg-[#FFCF06]/90 disabled:bg-[#e5e5e5] disabled:text-[#7a7a7a] disabled:opacity-100"
      >
        {loading ? "Verifying…" : "Verify"}
      </Button>

      <p className="mt-8 text-center text-[15px] text-[#6b6b6b]">
        {left > 0 ? (
          <span>Resend code in {formatTime(left)}</span>
        ) : (
          <button
            type="button"
            onClick={resend}
            className="font-medium text-[#ff0a78] hover:underline"
          >
            Resend code
          </button>
        )}
      </p>
    </div>
  );
}