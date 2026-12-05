<script lang="ts">
	export interface SearchableOption {
		value: string;
		label: string;
	}

	interface Props {
		options: SearchableOption[];
		value?: string;
		label?: string;
		placeholder?: string;
		searchPlaceholder?: string;
		emptyText?: string;
		onchange?: (value: string) => void;
		class?: string;
	}

	let {
		options,
		value = $bindable(''),
		label,
		placeholder = 'Pilih opsi...',
		searchPlaceholder = 'Cari...',
		emptyText = 'Tidak ditemukan',
		onchange,
		class: className = ''
	}: Props = $props();

	let open = $state(false);
	let query = $state('');
	let rootEl: HTMLDivElement | undefined = $state();
	let searchInputEl: HTMLInputElement | undefined = $state();

	const selected = $derived(options.find((o) => o.value === value));
	const filtered = $derived(
		query.trim()
			? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
			: options
	);

	function toggle() {
		open = !open;
		if (open) {
			query = '';
			queueMicrotask(() => searchInputEl?.focus());
		}
	}

	function choose(val: string) {
		value = val;
		open = false;
		query = '';
		onchange?.(val);
	}

	function handleWindowClick(e: MouseEvent) {
		if (open && rootEl && !rootEl.contains(e.target as Node)) {
			open = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') open = false;
	}
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleKeydown} />

<div bind:this={rootEl} class="relative w-full {className}">
	{#if label}
		<span class="block font-headline text-[13px] font-bold text-on-surface mb-1.5">{label}</span>
	{/if}

	<button
		type="button"
		aria-expanded={open}
		aria-haspopup="listbox"
		onclick={toggle}
		class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-md bg-surface-card text-[14px] font-medium shadow-xs transition-all cursor-pointer text-left {open
			? 'border border-primary ring-4 ring-primary/15 text-on-surface'
			: 'border border-outline-variant text-on-surface hover:border-outline'}"
	>
		<span class="truncate {selected ? 'text-on-surface' : 'text-on-surface-muted'}">
			{selected ? selected.label : placeholder}
		</span>
		<span
			class="material-symbols-outlined text-[18px] leading-none shrink-0 ml-2 {open
				? 'text-primary'
				: 'text-on-surface-muted'}"
			aria-hidden="true"
		>
			{open ? 'expand_less' : 'expand_more'}
		</span>
	</button>

	{#if open}
		<div
			class="absolute left-0 z-30 mt-2 w-full bg-surface-card rounded-md border border-outline-variant/80 shadow-[0_10px_25px_-5px_rgba(15,23,42,0.08),0_4px_10px_-4px_rgba(15,23,42,0.04)] overflow-hidden"
		>
			<div class="px-3 py-2.5 border-b border-outline-variant/60 bg-surface/70 flex items-center gap-2">
				<span class="material-symbols-outlined text-[18px] text-on-surface-muted shrink-0" aria-hidden="true">
					search
				</span>
				<input
					bind:this={searchInputEl}
					bind:value={query}
					type="text"
					placeholder={searchPlaceholder}
					autocomplete="off"
					class="w-full bg-transparent text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none"
				/>
			</div>

			<div role="listbox" aria-label={label ?? placeholder} class="p-1.5 max-h-56 overflow-y-auto flex flex-col gap-0.5">
				{#if filtered.length === 0}
					<p class="px-3 py-2.5 text-[13px] text-on-surface-muted text-center">{emptyText}</p>
				{:else}
					{#each filtered as opt (opt.value)}
						{@const isSelected = opt.value === value}
						<button
							type="button"
							role="option"
							aria-selected={isSelected}
							onclick={() => choose(opt.value)}
							class="w-full flex items-center justify-between px-3 py-2 rounded text-[14px] transition-colors text-left cursor-pointer {isSelected
								? 'font-medium bg-primary-container text-primary'
								: 'text-on-surface hover:bg-surface'}"
						>
							<span class="truncate">{opt.label}</span>
							{#if isSelected}
								<span class="material-symbols-outlined text-[18px] text-primary shrink-0" aria-hidden="true">
									check
								</span>
							{/if}
						</button>
					{/each}
				{/if}
			</div>
		</div>
	{/if}
</div>
