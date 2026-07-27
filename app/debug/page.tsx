'use client';

import { useEffect, useState } from 'react';

export default function DebugPage() {
  const [dbStatus, setDbStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkDb = async () => {
      try {
        const res = await fetch('/api/db-test');
        const data = await res.json();
        setDbStatus(data);
      } catch (error) {
        setDbStatus({ error: error instanceof Error ? error.message : String(error) });
      } finally {
        setLoading(false);
      }
    };

    checkDb();
  }, []);

  if (loading) return <div className="p-8">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Database Debug</h1>
      <pre className="bg-gray-100 p-4 rounded overflow-auto">
        {JSON.stringify(dbStatus, null, 2)}
      </pre>
    </div>
  );
}
