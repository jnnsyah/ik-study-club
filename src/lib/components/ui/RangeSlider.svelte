<script lang="ts">
	interface Props {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		unit?: string;
		label?: string;
		showZoomIcons?: boolean;
		class?: string;
	}

	let {
		value = $bindable(1),
		min = 1,
		max = 3,
		step = 0.1,
		unit = 'x',
		label = 'Kontrol slider',
		showZoomIcons = true,
		class: className = ''
	}: Props = $props();

	const formatted = $derived(
		Number.isInteger(step) ? `${value}${unit}` : `${value.toFixed(1)}${unit}`
	);
</script>

<div
	class="rounded-DEFAULT border border-outline-variant bg-surface-card px-4 py-3 flex items-center gap-3 {className}"
>
	{#if showZoomIcons}
		<span class="material-symbols-outlined text-[18px] text-on-surface-muted shrink-0" aria-hidden="true">
			zoom_out
		</span>
	{/if}

	<input
		type="range"
		{min}
		{max}
		{step}
		bind:value
		aria-label={label}
		class="w-full h-1.5 rounded-full bg-outline-variant/50 accent-primary cursor-pointer"
	/>

	{#if showZoomIcons}
		<span class="material-symbols-outlined text-[18px] text-on-surface-muted shrink-0" aria-hidden="true">
			zoom_in
		</span>
	{/if}

	<span class="font-mono text-mono-sm text-primary tabular-nums shrink-0 w-9 text-right">
		{formatted}
	</span>
</div>
