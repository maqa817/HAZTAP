import { availability, t as tr } from "./i18n";
import {
  useEffect,
  useRef,
  useId,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { X, MapPin } from "lucide-react";
import { useApp } from "./context";
import { type Group } from "../shared/domain";
const phoneLayout = window.matchMedia("(max-width: 740px)");
function watchLayout(update: () => void) {
  phoneLayout.addEventListener("change", update);
  return () => phoneLayout.removeEventListener("change", update);
}
export function usePhoneLayout() {
  return useSyncExternalStore(watchLayout, () => phoneLayout.matches);
}
export function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 38 38" width="34" height="34">
      <rect width="38" height="38" rx="10" fill="#2442bc" />
      <path d="M8 27V12h6v6h9v-6h6v15h-6v-5h-9v5Z" fill="white" />
      <path d="m8 12 6-5v5m9 0 6-5v5" fill="#ff957a" />
    </svg>
  );
}
export function Modal({
  title,
  close,
  children,
  className,
  dismissOnBackdrop = true,
  decoration,
}: {
  dismissOnBackdrop?: boolean;
  decoration?: ReactNode;
  title: string;
  close: () => void;
  children: ReactNode;
  className?: string;
}) {
  const app = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!,
      el = document.activeElement as HTMLElement;
    d.showModal();
    return () => {
      d.close();
      if (el?.isConnected) el.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (dismissOnBackdrop && e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="section-head">
          <h2 id={id}>{tr(title)}</h2>
          {decoration}
          <button aria-label={tr("Bağla")} className="iconbtn" onClick={close}>
            <X />
          </button>
        </div>
        <ErrorBox message={app.error} />
        {children}
      </div>
    </dialog>
  );
}
export function Seat({ g }: { g: Group }) {
  return (
    <span
      className={
        "seat " + (g.stale || !g.free ? "muted" : g.free === 1 ? "last" : "")
      }
    >
      <i />
      {availability(g)}
    </span>
  );
}
export function Area({ name }: { name: string }) {
  return (
    <span className="area">
      <MapPin />
      {name}
    </span>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{tr(label)}</span>
      {children}
    </label>
  );
}
export function Link({
  to,
  children,
  ...props
}: { to: string } & Pick<
  ComponentPropsWithoutRef<"a">,
  "children" | "className" | "aria-current" | "aria-label"
>) {
  const a = useApp();
  return (
    <a
      href={to}
      {...props}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        a.go(to);
      }}
    >
      {children}
    </a>
  );
}
export function ErrorBox({ message }: { message: string }) {
  return message ? (
    <p className="error" role="alert">
      {tr(message)}
    </p>
  ) : null;
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <h3>{tr(title)}</h3>
      {children}
    </div>
  );
}

// Native time controls can force a 12-hour clock regardless of the page language.
export function Clock24({value,onChange,name,required=false}:{value:string;onChange:(value:string)=>void;name?:string;required?:boolean}){
 return <input className="clock24" type="text" name={name} inputMode="numeric" autoComplete="off" placeholder="00:00" maxLength={5} required={required} value={value} pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="00:00 – 23:59"
 onChange={e=>{
 const raw=e.target.value;
 if(!raw||/^([01]?[0-9]|2[0-3]):[0-9]{0,2}$/.test(raw))return onChange(raw);
 const digits=raw.replace(/[^0-9]/g,"").slice(0,4);
 onChange(digits.length>2?digits.slice(0,2)+":"+digits.slice(2):digits)
 }}
 onBlur={()=>{if(/^[0-9]:[0-5][0-9]$/.test(value))onChange("0"+value)}}/>
}
