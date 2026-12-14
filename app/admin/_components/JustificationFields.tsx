import {
  JUSTIFICATION_MAX,
  JUSTIFICATION_MIN,
  reasonCodes,
  type ReasonCode,
} from "@/lib/platform/validation";

import { fieldClass, labelClass } from "./ui";

/** Reason code and written justification, required by every platform write. */
export function JustificationFields({
  idPrefix,
  reasons = Object.keys(reasonCodes) as ReasonCode[],
}: {
  idPrefix: string;
  reasons?: ReasonCode[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
      <div>
        <label htmlFor={`${idPrefix}-reason`} className={labelClass}>
          Gerekçe türü
        </label>
        <select
          id={`${idPrefix}-reason`}
          name="reasonCode"
          required
          defaultValue=""
          className={fieldClass}
        >
          <option value="" disabled>
            Seçin
          </option>
          {reasons.map((code) => (
            <option key={code} value={code}>
              {reasonCodes[code]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-justification`} className={labelClass}>
          Gerekçe
        </label>
        <textarea
          id={`${idPrefix}-justification`}
          name="justification"
          required
          minLength={JUSTIFICATION_MIN}
          maxLength={JUSTIFICATION_MAX}
          rows={2}
          aria-describedby={`${idPrefix}-justification-hint`}
          className={fieldClass}
        />
        <p
          id={`${idPrefix}-justification-hint`}
          className="mt-1 text-xs text-body"
        >
          Gerekçe Cael işlem kaydına, gerekçe türü müşterinin denetim kaydına
          yazılır. Kişisel veri yazmayın.
        </p>
      </div>
    </div>
  );
}
