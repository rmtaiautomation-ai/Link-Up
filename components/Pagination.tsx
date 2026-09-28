"use client";

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  const handlePrev = () => {
    onPageChange(currentPage === 0 ? totalPages - 1 : currentPage - 1);
  };

  const handleNext = () => {
    onPageChange(currentPage === totalPages - 1 ? 0 : currentPage + 1);
  };

  const maxVisible = 5;
  const startPage = Math.floor(currentPage / maxVisible) * maxVisible;
  const endPage = Math.min(startPage + maxVisible, totalPages);

  const pageNumbers = [];
  for (let i = startPage; i < endPage; i++) {
    pageNumbers.push(i);
  }

  return (
    <div className="mt-6 flex items-center justify-center gap-4">
      <button
        type="button"
        onClick={handlePrev}
        className="p-2 text-slate-400 hover:text-white transition-colors"
        aria-label="Previous page"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
      </button>

      <div className="flex items-center gap-2">
        {pageNumbers.map((idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onPageChange(idx)}
            aria-label={`Go to page ${idx + 1}`}
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-medium transition-colors ${
              idx === currentPage
                ? "bg-blue-600 text-white"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
            }`}
          >
            {idx + 1}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={handleNext}
        className="p-2 text-slate-400 hover:text-white transition-colors"
        aria-label="Next page"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>
      </button>
    </div>
  );
}
