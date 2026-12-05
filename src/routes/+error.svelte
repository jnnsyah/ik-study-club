<script lang="ts">
	import { page } from '$app/state';

	const isNotFound = $derived(page.status === 404);
	const title = $derived(isNotFound ? 'Halaman Tidak Ditemukan' : 'Terjadi Kesalahan');
	const message = $derived(
		isNotFound
			? 'Halaman yang kamu cari tidak tersedia atau sudah dipindahkan.'
			: page.error?.message || 'Maaf, terjadi gangguan pada sistem. Silakan coba lagi.'
	);
	const backHref = $derived(
		!page.data?.user ? '/login' : page.data.user.role === 'admin' ? '/admin' : '/'
	);
	const backLabel = $derived(!page.data?.user ? 'Kembali ke Login' : 'Kembali ke Beranda');
</script>

<svelte:head>
	<title>{page.status} — {title}</title>
</svelte:head>

<main class="min-h-screen w-full bg-surface px-6 py-16 flex flex-col items-center justify-between">
	<div aria-hidden="true" class="h-6"></div>

	<section
		aria-labelledby="error-title"
		class="w-full max-w-[420px] flex flex-col items-center text-center gap-4"
	>
		<p class="font-mono text-display-lg text-error tabular-nums tracking-tight">
			{page.status}
		</p>

		<div class="flex flex-col items-center gap-2">
			<h1 id="error-title" class="font-headline text-headline-md text-on-surface text-balance">
				{title}
			</h1>
			<p class="font-body text-body-md text-on-surface-muted text-pretty">
				{message}
			</p>
		</div>

		<div class="pt-3">
			<a
				href={backHref}
				class="inline-flex items-center justify-center rounded-md bg-primary hover:bg-primary-hover px-5 py-2.5 font-label text-label-lg text-on-primary whitespace-nowrap transition-colors duration-state-change"
			>
				{backLabel}
			</a>
		</div>
	</section>

	<footer class="pt-8 text-center">
		<p class="font-mono text-mono-sm text-on-surface-muted">Study Club by UKM IK</p>
	</footer>
</main>
