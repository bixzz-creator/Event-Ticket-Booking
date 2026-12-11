import { BrowserRouter } from 'react-router-dom';

export function AppRoutes() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-900 p-6">
      <section className="max-w-md w-full rounded-xl bg-white p-8 shadow-sm border border-slate-200 text-center">
        <h1 className="text-2xl font-bold tracking-tight">EventHub</h1>
        <p className="mt-2 text-sm text-slate-600">Frontend setup is ready.</p>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
