import type { ReactNode } from "react";

interface PageContainerProps {
  children: ReactNode;
  className?: string;
}

export function PageContainer({
  children,
  className = "",
}: PageContainerProps) {
  return (
    <div
      data-testid="page-container"
      className={`w-full space-y-6 ${className}`.trim()}
    >
      {children}
    </div>
  );
}
