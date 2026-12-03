import * as React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { EmptyState, ErrorState } from "../empty-state";

describe("EmptyState", () => {
  it("renders title and description", () => {
    render(
      <EmptyState
        icon={<span data-testid="icon" />}
        title="No sales yet"
        description="Record your first sale to see it here."
      />,
    );
    expect(screen.getByText("No sales yet")).toBeInTheDocument();
    expect(screen.getByText("Record your first sale to see it here.")).toBeInTheDocument();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  it("renders an optional action", () => {
    render(
      <EmptyState
        icon={<span />}
        title="Nothing here"
        description="Empty"
        action={<button type="button">Add sale</button>}
      />,
    );
    expect(screen.getByRole("button", { name: "Add sale" })).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("explains the failure and offers a retry", () => {
    render(
      <ErrorState
        title="Could not load records"
        message="Check your connection."
        onRetry={() => undefined}
      />,
    );
    expect(screen.getByText("Could not load records")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again|retry/i })).toBeInTheDocument();
  });
});
