import EditorShell from "@/features/editor/EditorShell";

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorShell id={decodeURIComponent(id)} />;
}
