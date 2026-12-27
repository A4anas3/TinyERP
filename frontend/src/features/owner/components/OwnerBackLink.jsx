import { ArrowLeft } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export function OwnerBackLink({ to, defaultSearch = '', children }) {
  const { state } = useLocation();
  return (
    <Link
      to={{ pathname: to, search: state?.returnSearch ?? defaultSearch }}
      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {children}
    </Link>
  );
}
