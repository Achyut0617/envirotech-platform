import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <p className="text-5xl font-bold text-slate-300">404</p>
      <p className="mt-2 font-medium">This page does not exist, or its module is switched off.</p>
      <Link to="/" className="mt-4 inline-block text-sm text-brand-700 hover:underline">Back to dashboard</Link>
    </div>
  );
}
