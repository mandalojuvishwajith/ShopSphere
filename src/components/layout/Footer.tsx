import React from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';

export const Footer: React.FC = () => {
  const { categories, loadingCategories, categoriesError } = useStore();

  return (
  <footer className="relative mt-24 border-t border-[#A5D3E8]/55 bg-[#EDF6FA]/90">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-full bg-gradient-to-br from-[#FFFFFF] via-[#D6EAF5] to-[#24B8B5]/40 border border-white flex items-center justify-center shadow-sm">
              <div className="h-3 w-3 rounded-full bg-gradient-to-tr from-[#164D59] to-[#24B8B5]" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-[#18313F]">
              Shop<span className="text-[#24B8B5] font-medium">Sphere</span>
            </span>
          </div>
          <p className="text-sm text-[#607987] max-w-sm leading-relaxed">
            Precision spatial hardware, planar acoustics, and anodized titanium instruments
            engineered with Frozen Sky frosted clarity for India.
          </p>
          <div className="text-xs text-[#91A6B2] font-mono">
            BENGALURU · MUMBAI · NEW DELHI · INR (₹)
          </div>
        </div>

        <div className="md:col-span-2 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#18313F]">
            Shop by Category
          </div>
          <ul className="space-y-2 text-sm text-[#607987]">
            {loadingCategories ? (
              <li className="text-xs text-[#91A6B2]">Loading categories...</li>
            ) : categoriesError ? (
              <li className="text-xs text-rose-600">Unable to load categories</li>
            ) : categories.length === 0 ? (
              <li className="text-xs text-[#91A6B2]">No categories available</li>
            ) : (
              categories.map((col) => (
                <li key={col.id}>
                  <Link
                    to={`/catalog?category=${col.slug}`}
                    className="hover:text-[#24B8B5] transition-colors"
                  >
                    {col.title}
                  </Link>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#18313F]">
            Experience
          </div>
          <ul className="space-y-2 text-sm text-[#607987]">
            <li>
              <Link to="/catalog" className="hover:text-[#24B8B5] transition-colors">
                Explore Store
              </Link>
            </li>
            <li>
              <Link to="/wishlist" className="hover:text-[#24B8B5] transition-colors">
                Favourites
              </Link>
            </li>
            <li>
              <Link to="/account" className="hover:text-[#24B8B5] transition-colors">
                My Profile & Orders
              </Link>
            </li>
            <li>
              <Link to="/checkout" className="hover:text-[#24B8B5] transition-colors">
                Place Order
              </Link>
            </li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#18313F]">
            Platform & Security
          </div>
          <ul className="space-y-2 text-sm text-[#607987]">
            <li>
              <Link to="/admin/login" className="hover:text-[#24B8B5] font-medium transition-colors">
                Administrator Portal
              </Link>
            </li>
            <li>
              <Link to="/admin" className="hover:text-[#24B8B5] font-medium transition-colors">
                Admin Analytics & n8n Console
              </Link>
            </li>
            <li>
              <Link to="/security-lab" className="hover:text-[#24B8B5] font-medium transition-colors">
                AutoShield Security Testing Lab
              </Link>
            </li>
            <li>Pan-India Insured Express Courier</li>
          </ul>
        </div>
      </div>

      <div className="mt-12 pt-6 border-t border-[#A5D3E8]/45 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#607987]">
        <p>© {new Date().getFullYear()} ShopSphere India Technologies Pvt. Ltd.</p>
        <p>Simulated demo payments · FastAPI + SQLite + n8n Automation</p>
      </div>
    </div>
  </footer>
  );
};
