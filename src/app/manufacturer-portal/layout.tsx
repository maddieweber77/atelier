import { ManufacturerHeader } from "@/components/manufacturer-portal/ManufacturerHeader";

export default function ManufacturerPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <ManufacturerHeader />
      <main className="max-w-5xl mx-auto px-8 py-8">{children}</main>
    </>
  );
}
