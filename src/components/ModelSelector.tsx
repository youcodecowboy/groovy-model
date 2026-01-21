'use client';

export interface ModelOption {
  id: string;
  name: string;
}

export const AVAILABLE_MODELS: ModelOption[] = [
  { id: 'llama-70b', name: 'Llama 3.3 70B' },
  { id: 'llama-8b', name: 'Llama 3.1 8B' },
  { id: 'qwen-72b', name: 'Qwen 2.5 72B' },
];

export interface ModelSelectorProps {
  value: string;
  onChange: (modelId: string) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function ModelSelector({ value, onChange, disabled, compact }: ModelSelectorProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={`bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded px-2 py-1 text-zinc-700 dark:text-zinc-300 ${compact ? 'text-xs' : 'text-sm'}`}
    >
      {AVAILABLE_MODELS.map((model) => (
        <option key={model.id} value={model.id}>{model.name}</option>
      ))}
    </select>
  );
}
