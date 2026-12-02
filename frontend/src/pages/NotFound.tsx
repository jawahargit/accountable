import { Link } from "react-router-dom";

import { PageHeader } from "../components/ui";

export function NotFound({ what }: { what?: string }) {
  return (
    <>
      <PageHeader
        title={what ? `This ${what} doesn't exist` : "Page not found"}
        subtitle={what ? "It may have been deleted." : "The address may be mistyped, or the page has moved."}
      />
      <Link to="/" className="btn secondary">
        Go to the dashboard
      </Link>
    </>
  );
}
