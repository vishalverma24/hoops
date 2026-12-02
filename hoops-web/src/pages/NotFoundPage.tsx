import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-4 px-5 py-20 text-center">
      <span className="num text-6xl font-extrabold text-accent">404</span>
      <p className="text-lg font-bold">That page is out of bounds.</p>
      <Link to="/" className="btn-primary">Back to home</Link>
    </div>
  );
}
