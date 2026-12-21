import Reveal from './Reveal';

export default async function Gifts({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return <Reveal key={code} code={code} />;
}
