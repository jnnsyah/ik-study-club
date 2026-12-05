<script lang="ts">
	export interface FilterPillItem {
		value: string;
		label: string;
	}

	interface Props {
		items: FilterPillItem[];
		value?: string;
		onchange?: (value: string) => void;
		class?: string;
	}

	let { items, value = $bindable(''), onchange, class: className = '' }: Props = $props();

	function select(val: string) {
		value = val;
		onchange?.(val);
	}
</script>

<div class="flex flex-wrap items-center gap-2 {className}" role="group">
	{#each items as item (item.value)}
		{@const active = value === item.value}
		<button
			type="button"
			aria-pressed={active}
			onclick={() => select(item.value)}
			class="inline-flex items-center justify-center rounded-full px-4 py-1.5 font-label text-label-sm transition-colors duration-state-change cursor-pointer {active
				? 'bg-primary text-on-primary'
				: 'border border-outline-variant bg-surface-card text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'}"
		>
			{item.label}
		</button>
	{/each}
</div>
