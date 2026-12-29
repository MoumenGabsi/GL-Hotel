# Shared UI

Reusable pieces for every page. Import them from `shared/ui`. Colours, fonts and radii are the CSS
variables of `src/styles/_tokens.scss`: use those instead of new values.

Put `class="tone-night"` on a container to make it, and every component inside, midnight blue.

| Piece | Use |
| --- | --- |
| `appButton` | On a `<button>` or `<a>`. `variant`: `primary` (one per view), `secondary`, `danger`, `danger-solid`; `small`, `block` |
| `<app-field>` | Label, hint and error around a native input, select or textarea |
| `fieldError(control, messages)` | The text for the field's `error` |
| `<app-checkbox-group>` | Several choices among named options; `[(selected)]` holds their ids |
| `<app-password-toggle>` | After a password input, inside its field |
| `<app-notice>` | Result of an action: `tone="error"` (default) or `"success"` |
| `<app-page-header>` | Page title, optional summary and back link, actions as content |
| `<app-panel>` | Titled white surface |
| `<app-table>` | Around a native `<table>`; rows stack on phones |
| `<app-photo>` | Photo cropped to 3:2, with a placeholder |
| `<app-price>` | Price in dinars, with the usual one crossed out during a promotion |
| `<app-badge>` | A short state: `tone` is `neutral`, `success` or `attention` |
| `<app-loading>`, `<app-empty-state>` | While a list loads, and when it is empty |
| `<app-moon>`, `moonPhase(date)` | The moon at a given phase |
| `<app-icon>` | Line icons; add new ones to `ICONS` |

`<app-confirm-dialog>`, in `shared/confirm-dialog`, asks before something that cannot be undone.

```html
<app-field
  label="Email"
  controlId="email"
  [error]="fieldError(form.controls.email, 'Enter a valid email address.')"
>
  <input id="email" type="email" formControlName="email" />
</app-field>

<button appButton variant="primary" type="submit">Save changes</button>
```
