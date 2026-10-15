import { NavLink } from "react-router";

export function Welcome() {
  return (
    <main className="flex justify-center items-center px-4 py-16 min-h-screen">
      <div className="w-full max-w-2xl text-center">
        <h1 className="font-bold text-gray-900 dark:text-white text-4xl sm:text-5xl tracking-tight">
          NestTrack
        </h1>

        <p className="mt-6 text-gray-600 dark:text-gray-300 text-lg leading-8">
          NestTrack is a CIS4914 Senior Design project advised by Dr. Ethan
          White. The project focuses on building or improving a software
          workflow for reviewing time-series drone imagery used in ecological
          research. The goal is to help researchers inspect flagged bird/nest
          candidate locations, annotate cases, manage uncertain labels or
          notes, and export cleaner labeled data for future analysis or
          modeling.
        </p>
        <div className="flex justify-center gap-4 mt-8">
          <NavLink
              to="/annotate"
              className="bg-gray-900 hover:bg-gray-700 dark:bg-white dark:hover:bg-gray-200 px-5 py-3 rounded-lg font-medium text-white dark:text-gray-900 transition"
            >
              View Sequences  
          </NavLink>
        </div>
        <div className="flex justify-center gap-4 mt-4">
          <a
            href="https://github.com/JolinaJ/NestTrack"
            target="_blank"
            rel="noreferrer"
            className="bg-gray-900 hover:bg-gray-700 dark:bg-white dark:hover:bg-gray-200 px-5 py-3 rounded-lg font-medium text-white dark:text-gray-900 transition"
          >
            GitHub
          </a>

          <a
            href="https://everglades.weecology.org/"
            target="_blank"
            rel="noreferrer"
            className="hover:bg-gray-100 dark:hover:bg-gray-800 px-5 py-3 border border-gray-300 dark:border-gray-600 rounded-lg font-medium text-gray-700 dark:text-gray-200 transition"
          >
            Lab Website
          </a>
        </div>
      </div>
    </main>
  );
}
