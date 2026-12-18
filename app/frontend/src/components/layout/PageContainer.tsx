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
      className={`mx-auto w-full max-w-[1440px] space-y-6 ${className}`.trim()}
    >
      {children}
    </div>
  );
}
