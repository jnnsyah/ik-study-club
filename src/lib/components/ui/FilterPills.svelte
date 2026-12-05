<script lang="ts">
	export interface FilterPillItem {
		value: string;
		label: string;
	}

	interface Props {
		items: FilterPillItem[];
		value?: string;
		variant?: 'pills' | 'segmented';
		onchange?: (value: string) => void;
		class?: string;
	}

	let {
		items,
		value = $bindable(''),
		variant = 'pills',
		onchange,
		class: className = ''
	}: Props = $props();

	function select(val: string) {
		value = val;
		onchange?.(val);
	}
</script>

{#if variant === 'segmented'}
	<div
		role="tablist"
		class="inline-flex items-center gap-1 bg-surface-card p-1 rounded-full border border-outline-variant/60 {className}"
	>
		{#each items as item (item.value)}
			{@const active = value === item.value}
			<button
				type="button"
				role="tab"
				aria-selected={active}
				onclick={() => select(item.value)}
				class="px-3 py-1 rounded-full font-label text-label-sm transition-colors duration-state-change ease-state-change cursor-pointer {active
					? 'bg-primary text-on-primary'
					: 'text-on-surface-muted hover:text-on-surface'}"
			>
				{item.label}
			</button>
		{/each}
	</div>
{:else}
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
{/if}
