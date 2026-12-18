import { Link } from "react-router-dom";
import { PageContainer } from "../../components/layout/PageContainer";
import { vi } from "../../shared/i18n/vi";

interface PlaceholderPageProps {
  title: string;
  screenId: string;
  showAccountLink?: boolean;
}

export function PlaceholderPage({
  title,
  screenId,
  showAccountLink = false,
}: PlaceholderPageProps) {
  return (
    <PageContainer>
      <div className="rounded-lg border border-border-subtle bg-surface p-6 shadow-sm">
        <span className="inline-block rounded-full border border-border-subtle bg-subtle px-2.5 py-0.5 text-xs font-medium text-text-secondary">
          {vi.placeholder.badge} ({screenId})
        </span>
        <h1 className="mt-3 text-xl font-semibold text-text-primary">
          {title}
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          {vi.placeholder.descriptionPrefix} <strong>{title}</strong>{" "}
          {vi.placeholder.descriptionSuffix}
        </p>

        {showAccountLink && (
          <div className="mt-5 border-t border-border-subtle pt-4">
            <Link
              to="/settings/account"
              className="inline-flex items-center rounded-md bg-accent px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
            >
              {vi.placeholder.accountLink}
            </Link>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
