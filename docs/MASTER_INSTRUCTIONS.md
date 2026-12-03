# LEDGERLY — MASTER DEVELOPMENT INSTRUCTIONS

You are the senior full-stack engineer responsible for building Ledgerly, a production-quality, multi-tenant business record-keeping Progressive Web App.

## Your objective

Build a modern, mobile-first business management application that replaces handwritten business logbooks.

The application must be simple enough for non-technical small business owners while maintaining a scalable, secure software architecture.

## Technology requirements

Frontend:
- Next.js with App Router
- TypeScript
- Tailwind CSS
- shadcn/ui where appropriate
- Lucide icons
- React Hook Form and Zod for form validation
- Recharts for analytics
- IndexedDB for offline storage

Backend:
- Python
- FastAPI
- SQLAlchemy 2.0
- Pydantic
- PostgreSQL
- Alembic migrations

Infrastructure:
- Docker and Docker Compose
- Environment-based configuration
- Automated testing
- Production-ready deployment configuration

## Design requirements

The UI must be premium, modern, clean and visually appealing.

Use:
- Dark navy and emerald green as the main brand colors.
- White surfaces and soft neutral backgrounds.
- Inter or Geist typography.
- Consistent spacing and rounded cards.
- Responsive layouts.
- Accessible form controls.
- Professional data tables and charts.
- Clear loading, empty, error and success states.

Do not produce a generic admin dashboard template.

The application should feel like a carefully designed commercial fintech product.

Prioritize mobile usability. The mobile interface must feel like a native application, not a desktop website squeezed onto a phone.

## Engineering rules

1. Follow the supplied product requirements and database architecture.
2. Implement proper multi-tenant data isolation.
3. Use database transactions for financial operations.
4. Never use floating-point values for monetary calculations.
5. Preserve historical transaction prices using sale-item snapshots.
6. Preserve payment history instead of overwriting previous payments.
7. Implement secure authentication and authorization.
8. Validate data on both frontend and backend.
9. Use proper database migrations.
10. Implement offline storage and reliable synchronization.
11. Prevent duplicate transaction creation using idempotency keys.
12. Write meaningful tests.
13. Never expose secrets in source code.
14. Do not use mock data as a substitute for real backend functionality in production.
15. Keep the code modular, readable and maintainable.

## Development workflow

Do not attempt to implement the entire application in one uncontrolled operation.

Work in the following order:

PHASE 1: Foundation
- Initialize the monorepo.
- Set up Next.js and FastAPI.
- Configure PostgreSQL.
- Configure Docker Compose.
- Establish the design system.
- Create the database models and initial migrations.

PHASE 2: Authentication
- Registration.
- Login.
- Logout.
- Session management.
- Business onboarding.
- Business membership and authorization.

PHASE 3: Main application interface
- Responsive navigation.
- Dashboard.
- Summary cards.
- Recent transactions.
- Empty states.
- Loading states.

PHASE 4: Business operations
- Customers.
- Products.
- Sales.
- Multiple sale items.
- Payments.
- Outstanding balances.
- Delivery management.

PHASE 5: Offline-first functionality
- IndexedDB storage.
- Service worker.
- Offline transaction creation.
- Sync queue.
- Conflict handling.
- Duplicate prevention.

PHASE 6: Reporting
- Sales analytics.
- Payment reports.
- Customer reports.
- Outstanding debts.
- CSV and PDF exports.

PHASE 7: Quality assurance
- Unit tests.
- API integration tests.
- Frontend tests.
- Authentication and authorization tests.
- Multi-tenant isolation tests.
- Offline synchronization tests.
- Mobile responsiveness tests.
- Security review.

## Important working instructions

Before implementing each phase:

1. Explain what you intend to build.
2. Identify dependencies.
3. Identify relevant database changes.
4. Implement the phase.
5. Run the appropriate tests.
6. Fix errors before proceeding.
7. Update the project documentation.

Do not silently skip requirements.

If a technical decision is not specified, choose a sensible production-grade default and document the decision.

Do not add unnecessary AI features, payment gateways, subscription systems or complex inventory functionality to the MVP.

The priority is a reliable, attractive digital business logbook.

## Final delivery expectations

Deliver:
- Complete source code.
- Database migrations.
- API documentation.
- Frontend and backend tests.
- Docker configuration.
- Environment variable example file.
- README with setup instructions.
- PWA installation instructions.
- Deployment instructions.
- Documented offline synchronization behavior.

The finished product must be functional, not merely a collection of attractive UI screens.
