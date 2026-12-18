import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Logo from "@/components/logo";

export interface RegisterData { firstName: string; lastName: string; email: string }

interface Props {
  onSubmit: (d: RegisterData) => void;
  onBack: () => void;
  loading?: boolean;
  error?: string;
}

const fieldCls =
  "h-10 rounded-none border-0 border-b border-input px-0 text-base shadow-none focus-visible:ring-0 focus-visible:border-foreground md:text-sm";

export function DetailsStep({ onSubmit, onBack, loading, error }: Props) {
  const [d, setD] = React.useState<RegisterData>({ firstName: "", lastName: "", email: "" });
  const set = (k: keyof RegisterData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setD((p) => ({ ...p, [k]: e.target.value }));

  const valid =
    d.firstName.trim() && d.lastName.trim() && /^\S+@\S+\.\S+$/.test(d.email);

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (valid) onSubmit(d); }}
      className="space-y-5"
    >
      <button type="button" onClick={onBack} aria-label="Back"
        className="-ms-1 inline-flex items-center text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-5 rtl:rotate-180" />
      </button>
      <div>
        <Logo />
        <h2 className="text-lg font-semibold">Create your account</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Tell us a bit about you. We’ll verify your email next.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label htmlFor="fn" className="text-xs font-normal text-muted-foreground">First name *</Label>
          <Input id="fn" autoComplete="given-name" value={d.firstName} onChange={set("firstName")} className={fieldCls} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ln" className="text-xs font-normal text-muted-foreground">Last name *</Label>
          <Input id="ln" autoComplete="family-name" value={d.lastName} onChange={set("lastName")} className={fieldCls} />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="em" className="text-xs font-normal text-muted-foreground">Email *</Label>
        <Input id="em" type="email" autoComplete="email" value={d.email} onChange={set("email")} className={fieldCls} />
      </div>

      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

      <Button type="submit" disabled={!valid || loading}
        className="h-11 w-full rounded-lg disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100">
        {loading ? "Please wait…" : "Continue"}
      </Button>
    </form>
  );
}