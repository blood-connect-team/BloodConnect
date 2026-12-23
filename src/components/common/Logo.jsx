import LogoImage from '../../assets/BloodConnectLogo.png';

export function Logo({ variant = 'full' }) {
  if (variant === 'image-only') {
    return <img src={LogoImage} alt="BloodConnect" className="h-14 w-auto" />;
  }

  if (variant === 'compact') {
    return (
      <div className="flex items-center gap-2.5">
        <img src={LogoImage} alt="BloodConnect" className="h-12 w-auto" />
        <span className="text-lg font-bold text-gray-900">Blood Connect</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3.5">
      <img src={LogoImage} alt="BloodConnect" className="h-16 w-auto" />
      <div>
        <div className="text-[28px] font-extrabold text-gray-900">Blood Connect</div>
        <div className="mt-0.5 text-[13px] text-gray-500">Emergency Blood Network</div>
      </div>
    </div>
  );
}
