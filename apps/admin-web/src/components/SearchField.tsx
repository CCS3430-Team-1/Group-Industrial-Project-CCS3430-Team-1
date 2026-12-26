const MAX_SEARCH_LENGTH = 100;

interface SearchFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

export function SearchField({ id, value, onChange }: SearchFieldProps) {
  return (
    <div className="admin-donation-filter">
      <label htmlFor={id}>Search</label>
      <div className="admin-donation-filter__search">
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          id={id}
          type="search"
          placeholder="Donor name or email"
          maxLength={MAX_SEARCH_LENGTH}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  );
}
