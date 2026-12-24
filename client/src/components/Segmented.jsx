/** iOS-style segmented control. The pill slides with transform only (see .seg in styles.css). */
export default function Segmented({ value, options, onChange, label, disabled }) {
  const i = Math.max(0, options.findIndex(([k]) => k === value));
  return (
    <div className="seg" role="radiogroup" aria-label={label} style={{ '--n': options.length, '--i': i }}>
      {options.map(([k, text]) => (
        <label key={k} className={value === k ? 'on' : ''}>
          <input type="radio" name={label} value={k} checked={value === k} disabled={disabled} onChange={() => onChange(k)} />
          {text}
        </label>
      ))}
    </div>
  );
}
