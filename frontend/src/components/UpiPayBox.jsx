import { useState } from "react";
import { Check, Copy, QrCode } from "@phosphor-icons/react";
import { toast } from "sonner";
import { rupees } from "../lib/utils";
import { buildUpiLink, getPaymentConfig, paymentQrSrc } from "../lib/paymentConfig";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/input";

/**
 * Payment collect box — do modes:
 *  1. UPI ID  → UPI ID copy + deep link open karein
 *  2. Scanner/QR → QR image dikhao / party scan kare
 * Amount optional hota hai (pending pass hota hai).
 */
export default function UpiPayBox({ upiId, payeeName, qrImage, amount, note }) {
  const [tab, setTab] = useState("upi");
  const [amountText, setAmountText] = useState(String(amount || 0));
  const [copied, setCopied] = useState(false);

  const cfg = getPaymentConfig();
  const vpa = String(upiId ?? cfg.upiId ?? "") || "";
  const payee = String(payeeName ?? cfg.payeeName ?? "Ram Darbar Transport") || "Ram Darbar Transport";
  const qr = String(qrImage ?? cfg.qrImage ?? "") || "";
  const value = Number(amountText || 0);
  const link = buildUpiLink({ upiId: vpa, payeeName: payee, amount: value, note });
  const resolvedQr = qr || paymentQrSrc(cfg);

  const copy = async () => {
    if (!vpa) {
      toast.error("UPI ID add karein");
      return;
    }
    try {
      await navigator.clipboard.writeText(vpa);
    } catch {
      try {
        const el = document.createElement("textarea");
        el.value = vpa;
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        el.remove();
      } catch {
        toast.error("Copy nahi ho paya - thoda slow copy karo");
        return;
      }
    }
    setCopied(true);
    toast.success("UPI ID copied");
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-xl bg-ink-100 p-1">
        <button
          type="button"
          onClick={() => setTab("upi")}
          className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
            tab === "upi" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600 hover:bg-ink-50"
          }`}
        >
          UPI ID
        </button>
        <button
          type="button"
          onClick={() => setTab("qr")}
          className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
            tab === "qr" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600 hover:bg-ink-50"
          }`}
        >
          Scanner / QR
        </button>
      </div>

      {tab === "upi" ? (
        <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">Payee</p>
          <p className="text-sm font-bold text-ink-800">{payee}</p>
          <p className="mt-2 break-all font-mono text-lg font-extrabold text-brand-600">{vpa || "UPI ID set karein"}</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-ink-900">{rupees(value || 0)}</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" onClick={copy} disabled={!vpa}>
              {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy UPI ID"}
            </Button>
            {link ? (
              <a href={link} className="inline-flex items-center justify-center rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white">
                Open UPI app
              </a>
            ) : null}
          </div>
          <p className="mt-2 text-[11px] text-ink-500">Party ko yeh UPI ID dekar payment karwalein.</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-ink-200 bg-white p-4">
          <div className="flex h-60 w-60 items-center justify-center rounded-xl bg-white p-3 ring-1 ring-ink-200">
            {resolvedQr ? (
              <img src={resolvedQr} alt="UPI QR code" className="h-full w-full object-contain" />
            ) : (
              <p className="text-[11px] font-bold text-ink-600">QR image add karein</p>
            )}
          </div>
          <p className="text-xs font-bold text-ink-700">{value > 0 ? `${rupees(value)} me se payment karwalein` : "Koi payment me se hai"}</p>
          <p className="text-[11px] text-ink-500">Koi bhi UPI app (GPay, PhonePe, Paytm) se QR scan karke pay karein.</p>
          {vpa ? <p className="font-mono text-xs font-bold text-ink-700">{vpa}</p> : null}
        </div>
      )}

      {amount != null ? (
        <Field label="Amount (₹)">
          <Input type="number" min="0" step="0.01" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
        </Field>
      ) : null}
    </div>
  );
}
