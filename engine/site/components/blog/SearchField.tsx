import { Search } from 'lucide-react';
import { comesAs } from '@/lib/entrance';

interface SearchFieldProps {
    label: string;
    value: string;
    onFocus: () => void;
    onChange: (value: string) => void;
}

export default function SearchField({ label, value, onFocus, onChange }: SearchFieldProps) {
    return (
        <div role="search" style={comesAs(1)} className="blog-top animate-fade-up blog-search relative mb-4">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
                type="search"
                value={value}
                placeholder={label}
                aria-label={label}
                onFocus={onFocus}
                onChange={(event) => onChange(event.target.value)}
                className="w-full rounded-control-lg bg-(--chip) py-2 pl-9 pr-3 text-base sm:text-sm text-primary placeholder:text-neutral-500 [&::-webkit-search-cancel-button]:grayscale focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
        </div>
    );
}
