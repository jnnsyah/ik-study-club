<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Input } from '#lib/components/ui';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
	let submitting = $state(false);
</script>

<svelte:head>
	<title>Masuk Portal Study Club — UKM Informatika &amp; Komputer</title>
</svelte:head>

<main class="min-h-screen bg-surface flex flex-col items-center px-gutter-md py-gutter-lg">
	<div aria-hidden="true" class="flex-1 min-h-8"></div>

	<article class="w-full max-w-md flex flex-col items-center">
		<header class="flex flex-col items-center text-center gap-1 mb-12 sm:mb-16">
			<h1 class="font-headline text-headline-lg tracking-tight text-on-surface text-balance">
				Alloooo!
			</h1>
			<p class="font-body text-body-md text-on-surface-muted text-pretty">
				Let's Publish our Project
			</p>
		</header>

		<div class="w-full max-w-[300px] mx-auto flex flex-col gap-gutter-md">
			{#if form?.message}
				<div
					role="alert"
					class="rounded-DEFAULT bg-error-container px-gutter-md py-2 text-center font-body text-body-sm text-on-error-container"
				>
					{form.message}
				</div>
			{/if}

			<form
				method="POST"
				use:enhance={() => {
					submitting = true;
					return async ({ update }) => {
						await update();
						submitting = false;
					};
				}}
				class="w-full flex flex-col gap-gutter-md"
				novalidate
			>
				<Input
					id="identifier-input"
					name="identifier"
					type="text"
					variant="underline"
					autocomplete="username"
					aria-label="NIM atau Email"
					placeholder="Masukkan NIM atau email"
					value={form?.identifier ?? ''}
					error={form?.errors?.identifier}
					required
				/>

				<Input
					id="password-input"
					name="password"
					type="password"
					variant="underline"
					autocomplete="current-password"
					aria-label="Password"
					placeholder="Masukkan password"
					error={form?.errors?.password}
					required
				/>

				<div class="pt-gutter-sm">
					<Button type="submit" variant="primary" loading={submitting} class="w-full">
						Masuk
					</Button>
				</div>
			</form>
		</div>
	</article>

	<footer class="flex-1 min-h-12 flex items-center justify-center text-center">
		<p class="font-mono text-mono-sm text-primary tracking-wide">
			- Learn Together /w UKM IK -
		</p>
	</footer>
</main>
