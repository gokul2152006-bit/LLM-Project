export default function SiteHeader({results = false}: {results?: boolean}) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
        <a className="block rounded-md" href="/">
          <img className="h-auto w-44 rounded-md sm:w-52" src="/tokenwise-logo.png" alt="TokenWise home" width={648} height={216} />
        </a>
        {results && (
          <nav aria-label="Main navigation" className="flex items-center gap-5 text-sm">
            <a href="#estimate" className="font-semibold text-stone-700 no-underline hover:text-brand-700">Estimate results</a>
          </nav>
        )}
      </div>
    </header>
  );
}
