import { NavLink } from "react-router";

export function Welcome() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-16">
      <div className="w-full max-w-2xl text-center">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-5xl">
          NestTrack
        </h1>

        <p className="mt-6 text-lg leading-8 text-gray-600 dark:text-gray-300">
          NestTrack is a CIS4914 Senior Design project advised by Dr. Ethan
          White. The project focuses on building or improving a software
          workflow for reviewing time-series drone imagery used in ecological
          research. The goal is to help researchers inspect flagged bird/nest
          candidate locations, annotate cases, manage uncertain labels or
          notes, and export cleaner labeled data for future analysis or
          modeling.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <NavLink
              to="/annotate"
              className="rounded-lg bg-gray-900 px-5 py-3 font-medium text-white transition hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
            >
              View Sequences  
          </NavLink>
        </div>
        <div className="mt-4 flex justify-center gap-4">
          <a
            href="https://github.com/JolinaJ/NestTrack"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-gray-900 px-5 py-3 font-medium text-white transition hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
          >
            GitHub
          </a>

          <a
            href="https://everglades.weecology.org/"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-gray-300 px-5 py-3 font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            Lab Website
          </a>
        </div>
      </div>
    </main>
  );
}
