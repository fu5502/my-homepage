export default function PrimaryText({ children }) {
  return (
    <span className="primary-text text-theme-900 dark:text-theme-200 drop-shadow-[0_1px_1px_rgba(255,255,255,0.55)] dark:drop-shadow-none text-sm">
      {children}
    </span>
  );
}
