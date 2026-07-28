import JoinClient from "./JoinClient";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <main className="app-shell start-screen">
      <div className="safe-wrap">
        <div className="brand" aria-label="Green Felt Club"><span className="brand-suits" aria-hidden="true">♠ ♦ ♣ ♥</span><h1>Green Felt Club</h1><p>Join table {code.toUpperCase()}</p></div>
        <JoinClient code={code.toUpperCase()} />
      </div>
    </main>
  );
}
