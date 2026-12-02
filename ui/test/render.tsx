import React, { type ReactElement } from "react";
import { render, type RenderResult } from "@testing-library/react";
import { AppRoot } from "@dynatrace/strato-components/core";
import { MemoryRouter } from "react-router-dom";

/** Renders inside the Strato AppRoot (intl, theming) and a router. */
export function renderWithProviders(
  ui: ReactElement,
  { route = "/" }: { route?: string } = {},
): RenderResult {
  return render(
    <AppRoot>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </AppRoot>,
  );
}
