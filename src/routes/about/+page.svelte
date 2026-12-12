<script lang="ts">
	import stats from '../../../docs/zoo-statistics.json';
	import succinctnessTex from '../../../docs/zoo-succinctness-table.tex?url';
	import translationsTex from '../../../docs/zoo-translatability-table.tex?url';
	import queriesTex from '../../../docs/zoo-queries-table.tex?url';
	import transformationsTex from '../../../docs/zoo-transformations-table.tex?url';
	import MathText from '$lib/components/MathText.svelte';
	import { getGlobalRefNumber, getReferences } from '$lib/data/references.js';

	const paper = getReferences('kahdian2027tractable')[0];
	let copyStatus = $state('');

	async function copyCitation() {
		try {
			await navigator.clipboard.writeText(paper.bibtex ?? '');
			copyStatus = 'BibTeX copied.';
		} catch {
			copyStatus = 'Clipboard access is unavailable. Select and copy the entry below.';
		}
	}

	const aboutReferences = getReferences('Fargier_2013', 'kahdian2027tractable');
</script>

<svelte:head>
	<title>About - Tractable Circuit Zoo</title>
</svelte:head>

<div class="about-page">
	<header class="about-header">
		<a href="/" class="back-link">&lt;- Back to Zoo</a>
		<h1>Welcome to the Tractable Circuit Zoo</h1>
	</header>

	<main class="about-content">
		<section>
			<MathText
				as="p"
				text={`Boolean functions are one of the most basic objects in computer science, with countless applications demanding their efficient representation, manipulation, and querying. However, the \\emph{succinctness} of a representation is usually in tension with its \\emph{tractability} for manipulation and querying. The \\emph{tractable circuit zoo} catalogs known representation languages together with their relations in terms of succinctness and tractability. While research in the area spans many decades, lots of progress has been made just recently, and much work remains. We hope the zoo may serve as an open source survey of the area that grows as our understanding does.`}
			/>
		</section>

		<section id="citation" class="citation">
			<h2>Cite the Zoo</h2>
			<p>David Kahdian, Oliver Broadrick, Renato L. Geh, and Guy Van den Broeck.
				<em>A Tractable Circuit Zoo.</em> AAAI Conference on Artificial Intelligence (AAAI-27), 2027. Accepted, forthcoming.</p>
			<button type="button" class="copy-citation" onclick={copyCitation}>Copy BibTeX</button>
			<span role="status">{copyStatus}</span>
			<pre>{paper.bibtex}</pre>
		</section>

		<section>
			<h2>How results enter the Zoo</h2>
			<p>Maintainers explicitly record claims and their sources. The propagator derives additional entries from those claims, using rules such as transitivity of succinctness. Stripes mark entries inferred by the propagator. Many inferred entries already appear in the literature.</p>
			<p>The paper identifies and justifies its original mathematical contributions. The Zoo uses stripes to show how an entry was obtained. The bibliography and proof panels give its sources.</p>
			<p>Use Sandbox to try hypothetical claims and inspect their consequences. Select Review, then Contribute to have the Zoo validate your edits and open a GitHub pull request. Maintainers verify the mathematics and citations. The propagator supplies additional inferences and consistency checks.</p>
		</section>

		<section>
			<h2>Coverage</h2>
			<p>The Zoo lists {stats.languages} language entries and {stats.claimUnits.toLocaleString('en-US')} claim units across succinctness, queries, and transformations. Of those, {stats.closedClaims.toLocaleString('en-US')} are established and {stats.openClaims} are open. The propagator inferred {stats.inferredClaimUnits.toLocaleString('en-US')} of the established units ({stats.propagatedPercentage}%), with a further {stats.batchClaimUnits} instances of recorded batch claims.</p>
			<p>Polynomial-time translation is tracked separately. The Zoo has evidence for {stats.translations.closedClaims} of {stats.translations.claimUnits} directed translation entries.</p>
			<ul class="publication-tables" aria-label="Download LaTeX tables">
				<li><a href={succinctnessTex} download="zoo-succinctness-table.tex">Succinctness</a></li>
				<li><a href={translationsTex} download="zoo-translatability-table.tex">Translatability</a></li>
				<li><a href={queriesTex} download="zoo-queries-table.tex">Queries</a></li>
				<li><a href={transformationsTex} download="zoo-transformations-table.tex">Transformations</a></li>
			</ul>
		</section>

		<section>
			<h2>Central Concepts</h2>
			<MathText
				as="p"
				text={`We give informal descriptions of some central concepts, leaving formal definitions to the literature (see, e.g., \\citet{Fargier_2013,kahdian2027tractable}).`}
			/>

			<MathText
				as="p"
				text={`\\textbf{Representation Language}: A representation language is a method of expressing Boolean functions, such as a truth table or a class of Boolean circuits. Slightly more formally, a representation language is a pair $(R,I)$ where $R$ is a set of strings (over some fixed alphabet) and $I$ is an \\emph{interpretation function} that maps each $r\\in R$ to the Boolean function that $r$ \\emph{represents}. The \\emph{size} of a representation $r\\in R$ is its length (number of symbols) denoted $|r|$.`}
			/>

			<MathText
				as="p"
				text={`\\textbf{Succinctness}: Let $A$ and $B$ be representation languages. We say $a\\in A$ and $b\\in B$ are \\emph{equivalent} if they represent the same function. We say $A$ is \\emph{at least as succinct as} $B$, denoted $A\\le B$, if for every $b\\in B$ there is an equivalent and not too much larger $a\\in A$, specifically, $|a|\\le |b|^{O(1)}$.`}
			/>

			<MathText
				as="p"
				text={`\\textbf{Tractability}: We say a query (such as "is $f$ satisfiable?") is \\emph{tractable} for a representation language $A$ if there exists an algorithm which given any $a\\in A$ answers the query in polynomial time (in the input length $|a|$). Similarly, a transformation (such as "negate $f$" or "conjoin $f$ and $g$") is tractable for representation language $A$ if there exists an algorithm which given input representation(s) in $A$ computes a correct output representation in $A$ in polynomial time (in the length of the input).`}
			/>
		</section>

		<section>
			<h2>Some Technical Notes</h2>
			<MathText
				as="p"
				text={`\\textbf{Non-Strings}: For representation languages not directly defined as strings, e.g. circuits or decision diagrams, one may freely take a reasonable encoding of the object into a string, and the theory will be unaffected (since it does not distinguish between polynomial changes in size). Equivalently, one may think of a separate size measure defined directly on such objects (e.g, the number of nodes) which is polynomially related to the length of reasonable encodings.`}
			/>

			<MathText
				as="p"
				text={`\\textbf{Classes of Representation Languages}: We’d like to include representation languages like $OBDD_<$, which contains all OBDDs respecting a specific variable order $<$. However, there are infinitely many different $OBDD_<$ languages, one for every choice of $<$. Therefore we include \\emph{classes of representation languages} in the zoo. For example, $\\{OBDD_<\\}_{orders <}$. We extend the definition of succinctness to classes as follows. We say class $\\mathcal{B}$ is at least as succinct as class $\\mathcal{A}$, denoted $\\mathcal{B}\\le \\mathcal{A}$, if for every $A\\in \\mathcal{A}$ there exists a $B\\in \\mathcal{B}$ such that $B\\le A$. In the special case of singleton classes (classes containing a single representation language), this recovers the behavior of the usual definition of succinctness. For larger classes, it behaves in the intuitive way. For example $OBDD\\le \\{OBDD_<\\}$ but $\\{OBDD_<\\}\\not\\le OBDD$, and $\\{SDNNF_T\\}\\le \\{OBDD_<\\}$ but $\\{OBDD_<\\}\\not\\le\\{SDNNF_T\\}$. Such a definition allows us to consider representation languages and classes of representation languages in a common way. To avoid excessive braces throughout the zoo, we just write $OBDD_<$ to mean the class $\\{OBDD_<\\}$ (and similar for classes involving vtrees).`}
			/>

			<MathText
				as="p"
				text={`\\textbf{Quasipolynomial Succinctness}: Actually, we further distinguish between polynomial and quasipolynomial size since some central languages are known to support quasipolynomial compilations, whereas others have exponential separations. See the succinctness table for notation. Recall that functions with \\emph{polynomial} growth are in $n^{O(1)}$ whereas functions with \\emph{quasipolynomial} growth are in $n^{\\log^{O(1)} n}$.`}
			/>
		</section>

		<section class="references-section">
			<h2>
				References
				<a class="full-bibliography-link" href="/bibliography">(full bibliography)</a>
			</h2>

			<ol class="reference-list">
				{#each aboutReferences as reference}
					<li class="reference-item">
						<span class="reference-number" title={`Reference ${getGlobalRefNumber(reference.id) ?? '?'}`}>
							[{getGlobalRefNumber(reference.id) ?? '?'}]
						</span>
						{#if reference.href && reference.href !== '#'}
							<a
								class="reference-link"
								href={reference.href}
								target="_blank"
								rel="noreferrer noopener"
							>
								{reference.title}
							</a>
						{:else}
							<span>{reference.title}</span>
						{/if}
					</li>
				{/each}
			</ol>
		</section>
	</main>
</div>

<style>
	.about-page {
		max-width: 48rem;
		margin: 0 auto;
		padding: 2rem 1.5rem;
		color: #334155;
	}

	.citation {
		padding: 1rem;
		border: 1px solid #cbd5e1;
		border-radius: 0.5rem;
	}

	.citation pre {
		margin-top: 0.75rem;
		padding: 0.75rem;
		overflow: auto;
		background: #f1f5f9;
		font-size: 0.8125rem;
	}

	.publication-tables {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1rem;
		margin-top: 0.5rem;
	}

	.publication-tables a {
		color: #1d4ed8;
		text-decoration: underline;
	}

	.copy-citation {
		margin-top: 0.5rem;
		padding: 0.375rem 0.625rem;
		border: 1px solid #cbd5e1;
		border-radius: 0.375rem;
	}

	.about-header {
		margin-bottom: 2rem;
	}

	.back-link {
		display: inline-block;
		margin-bottom: 1rem;
		color: #2563eb;
		text-decoration: none;
		font-size: 0.875rem;
	}

	.back-link:hover {
		text-decoration: underline;
	}

	h1 {
		font-size: 1.75rem;
		font-weight: 700;
		color: #0f172a;
		margin: 0;
	}

	h2 {
		font-size: 1.125rem;
		font-weight: 600;
		color: #1e293b;
		margin: 0 0 0.5rem;
	}

	.about-content section {
		margin-bottom: 1.5rem;
	}

	p {
		line-height: 1.65;
		margin: 0 0 0.75rem;
		color: #475569;
	}

	.about-content :global(.math-text) {
		line-height: 1.65;
		margin: 0 0 0.75rem;
		color: #475569;
	}

	a {
		color: #2563eb;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
	}

	.references-section {
		border-top: 1px solid #e2e8f0;
		padding-top: 1rem;
	}

	.full-bibliography-link {
		font-size: 0.8125rem;
		font-weight: 500;
		margin-left: 0.35rem;
	}

	.reference-list {
		display: grid;
		gap: 0.55rem;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.reference-item {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.5rem;
		color: #475569;
		font-size: 0.875rem;
		line-height: 1.5;
	}

	.reference-number {
		color: #0f172a;
		font-weight: 600;
	}

	.reference-link {
		overflow-wrap: anywhere;
	}
</style>
