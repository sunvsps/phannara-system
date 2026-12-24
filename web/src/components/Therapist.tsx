import { Icon } from './ui';

interface Props { therapist: { id: string; name: string; photo: string | null }; className: string }
const src = (t: Props['therapist']) => `/api/therapists/${t.id}/photo?v=${t.photo}`;

export const TherapistFace = ({ therapist: t, className }: Props) => (t.photo
  ? <img src={src(t)} alt="" className={`${className} object-cover object-top`} />
  : <span className={`${className} bg-surface-container text-on-surface-variant inline-flex items-center justify-center`}><Icon name="person" className="!text-[28px]" /></span>);

export const TherapistPhoto = ({ therapist: t, className }: Props) => (t.photo
  ? <img src={src(t)} alt={t.name} loading="lazy" className={`${className} object-cover`} />
  : <div className={`${className} bg-surface-container flex items-center justify-center text-on-surface-variant`}><Icon name="person" className="!text-[64px]" /></div>);
