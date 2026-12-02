# SLO Catalog

A Dynatrace app that shows the environment's service-level objectives (Platform SLO API, `/platform/slo/v1`) as tiles, filterable by one or more app IDs. Selecting a tile opens a details sidebar showing the SLI and tags, where you can edit the notes, target percentage and latency target.

## SLO conventions

The SLO API has no native fields for app ID or latency target, so the catalog reads them from SLO tags:

| Catalog field | Source | Example |
| --- | --- | --- |
| App ID | `appid` tag (repeatable; an SLO can belong to several apps) | `appid:checkout` |
| Target percentage | `target` of the SLO's first criterion | `99.5` |
| Window | `timeframeFrom`/`timeframeTo` of the first criterion | `now-28d` → "28 days" |
| Latency target (ms) | `latency_ms` tag (`300`, `300ms`) | `latency_ms:300` |
| Notes (editable) | SLO description; blank notes remove it | |

The tag keys are defined in `ui/app/slo/model.ts` (`APP_ID_TAG_KEY`, `LATENCY_TAG_KEY`). Targets and notes are edited separately. Each save changes only its own fields (criterion 1's target and the `latency_ms` tag, or the description) and leaves everything else on the SLO unchanged. Updates use optimistic locking, so a concurrent change surfaces as a conflict and doesn't silently overwrite it.

Filters are kept in the URL (`?appid=checkout&appid=payments`), so a filtered view can be shared as a link.

Required scopes: `slo:slos:read`, plus `slo:slos:write` for editing.

## Available Scripts

In the project directory, you can run:

### `npm run start`

Runs the app in the development mode using the Vite dev server. A new browser window with your running app will be automatically opened.

Edit a component file in `ui` and save it. The changes are applied through hot module replacement. You may also see any errors in the console.

### `npm run build`

Builds the app for production to the `dist` folder. It bundles your app with Vite in production mode, using code splitting to optimize the build for the best performance.

### `npm test`

Runs the Vitest suite (unit tests for the SLO model and API layer, and component tests for the tiles, details sidebar and catalog page). Use `npm run test:watch` while developing.

### `npm run deploy`

Builds the app (with Vite and code splitting) and deploys it to the specified environment in `app.config.json`.

### `npm run create:function`

Generates a new serverless function for your app in the `api` folder.

### `npm run create:action`

Generates a new custom workflow action for your app in the `actions` folder.

### `npm run uninstall`

Uninstalls the app from the specified environment in `app.config.json`.

### `npm run update`

Updates @dynatrace-scoped packages to the latest version and applies automatic migrations.

### `npm run info`

Outputs the CLI and environment information.

### `npm run help`

Outputs help for the Dynatrace App Toolkit.

## Learn more

You can find more information on how to use all the features of the new Dynatrace Platform in [Dynatrace Developer](https://dt-url.net/developers).

To learn React, check out the [React documentation](https://reactjs.org/).
