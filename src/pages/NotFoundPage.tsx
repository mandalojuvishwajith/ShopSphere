import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { GlassBadge, GlassButton } from '../components/ui/GlassPrimitives';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="pt-32 sm:pt-40 pb-24 px-4 sm:px-6 max-w-xl mx-auto">
      <div className="liquid-glass-elevated rounded-[36px] p-8 sm:p-12 text-center space-y-5">
        <div className="mx-auto h-14 w-14 rounded-full bg-[#24B8B5]/12 border border-[#24B8B5]/35 flex items-center justify-center text-[#24B8B5]">
          <Compass className="h-6 w-6" />
        </div>
        <GlassBadge accent>404 · Page Not Found</GlassBadge>
        <h1 className="text-3xl font-semibold glacier-gradient-text">
          This route does not exist.
        </h1>
        <p className="text-sm text-[#607987] leading-relaxed">
          The page you requested could not be found on ShopSphere India. Return to the storefront or
          explore our hardware catalogue.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <GlassButton onClick={() => navigate('/')}>Return Home</GlassButton>
          <GlassButton variant="glass" onClick={() => navigate('/catalog')}>
            Explore Hardware
          </GlassButton>
          <GlassButton variant="glass" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
            Go Back
          </GlassButton>
        </div>
      </div>
    </div>
  );
};
