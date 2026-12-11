import React from 'react';

export type SettingsSectionProps = {
  title: string;
  // One line under the title.
  description?: string;
  children: React.ReactNode;
  key?: React.Key;
};

// FRA-268: a titled group of settings rows on a plain surface (Profile).
export function SettingsSection({ title, description, children }: SettingsSectionProps) {
  const id = React.useId();
  return (
    <section className="v2-settings" aria-labelledby={id}>
      <div className="v2-settings__header">
        <h2 id={id} className="v2-settings__title">{title}</h2>
        {description ? <p className="v2-settings__description">{description}</p> : null}
      </div>
      <div className="v2-settings__rows">{children}</div>
    </section>
  );
}

export type SettingRowProps = {
  label: string;
  // The current value, or what the setting does ("TCF Canada · exam in 1–3 months").
  value?: string;
  // On the right: a button, a SegmentedControl, a picker.
  control?: React.ReactNode;
  // A live line under the row: "Saving…", "Saved".
  status?: string;
  // Shown as an alert under the row.
  error?: string;
  // An editor that opens under the row (the goal picker, the password form).
  children?: React.ReactNode;
  key?: React.Key;
};

// FRA-268: one setting — label and value on the left, its control on the
// right (stacked on phones), a status line, and an optional editor below.
export function SettingRow({ label, value, control, status = '', error, children }: SettingRowProps) {
  const id = React.useId();
  return (
    <div className="v2-setting" role="group" aria-labelledby={id}>
      <div className="v2-setting__main">
        <div className="v2-setting__text">
          <p id={id} className="v2-setting__label">{label}</p>
          {value ? <p className="v2-setting__value">{value}</p> : null}
        </div>
        {control ? <div className="v2-setting__control">{control}</div> : null}
      </div>
      <p className="v2-setting__status" role="status">{status}</p>
      {error ? <p className="v2-setting__error" role="alert">{error}</p> : null}
      {children ? <div className="v2-setting__editor">{children}</div> : null}
    </div>
  );
}
