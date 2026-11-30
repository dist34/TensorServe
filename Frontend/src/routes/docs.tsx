import { createFileRoute } from "@tanstack/react-router";

import ApiDocumentation from "@/components/inferx/api-documentation";
import { TensorServeStarfield } from "@/components/inferx/tensorserve-starfield";
import { ProtectedRoute } from "@/components/protected-route";
import { Sidebar } from "@/components/sidebar";

export const Route = createFileRoute("/docs")({
  component: ApiDocumentationPage,
});

function ApiDocumentationPage() {
  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-background">
        <TensorServeStarfield />
        <Sidebar />
        <main className="relative z-[1] min-w-0 flex-1 overflow-auto lg:ml-[248px]">
          <ApiDocumentation />
        </main>
      </div>
    </ProtectedRoute>
  );
}
