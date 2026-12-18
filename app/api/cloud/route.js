export async function POST() {
  return Response.json(
    { error: "Use the workspace creative-analysis function." },
    { status: 410 },
  );
}
