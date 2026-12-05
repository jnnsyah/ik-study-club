<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	interface Props extends HTMLInputAttributes {
		variant?: 'boxed' | 'underline';
		label?: string;
		error?: string;
		value?: string;
		mono?: boolean;
	}

	let {
		variant = 'boxed',
		label,
		error,
		value = $bindable(''),
		type = 'text',
		mono = false,
		id,
		class: className = '',
		...rest
	}: Props = $props();

	let showPassword = $state(false);
	const inputType = $derived(type === 'password' && showPassword ? 'text' : type);

	const baseClasses = $derived(
		variant === 'underline'
			? `w-full rounded-none border-0 bg-transparent px-0 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-muted/70 focus:ring-0 ${
					error
						? 'border-b-2 border-error focus:border-error'
						: 'border-b border-outline-variant focus:border-b-2 focus:border-primary'
				} ${type === 'password' ? 'pr-8' : ''}`
			: `w-full rounded-DEFAULT border bg-surface-card px-3 py-2 text-body-sm text-on-surface placeholder:text-on-surface-muted/70 focus:outline-none ${
					mono ? 'font-mono' : 'font-body'
				} ${
					error
						? 'border-error focus:border-error focus:ring-2 focus:ring-error/20'
						: 'border-outline-variant focus:border-primary focus:ring-2 focus:ring-primary/25'
				} ${type === 'password' ? 'pr-9' : ''}`
	);
</script>

<div class="flex flex-col gap-1.5 {className}">
	{#if label}
		<label for={id} class="font-headline text-[13px] font-bold text-on-surface">
			{label}
		</label>
	{/if}

	<div class="relative flex items-center">
		<input
			{id}
			type={inputType}
			bind:value
			aria-invalid={error ? 'true' : undefined}
			class={baseClasses}
			{...rest}
		/>
		{#if type === 'password'}
			<button
				type="button"
				aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
				onclick={() => (showPassword = !showPassword)}
				class="absolute right-1.5 p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
			>
				<span class="material-symbols-outlined text-[18px]" aria-hidden="true">
					{showPassword ? 'visibility_off' : 'visibility'}
				</span>
			</button>
		{/if}
	</div>

	{#if error}
		<span class="font-body text-label-sm text-error">{error}</span>
	{/if}
</div>
