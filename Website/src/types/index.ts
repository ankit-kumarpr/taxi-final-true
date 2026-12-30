export type NavItem = {
  label: string;
  href: string;
  children?: { label: string; href: string; description?: string }[];
};

export type RouteItem = {
  slug: string;
  from: string;
  to: string;
  distanceKm: number;
  duration: string;
  startingPrice: number;
  driverAllowance: number;
  sampleNote: string;
  description: string;
  popular?: boolean;
};

export type Vehicle = {
  slug: string;
  name: string;
  category: string;
  seats: number;
  luggage: string;
  summary: string;
  description: string;
  features: string[];
  sampleFareNote: string;
  image: string;
};

export type TourPackage = {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  contentHtml: string;
  fromLocation: string;
  toLocation: string;
  distance: string;
  duration: string;
  priceFrom: number | null;
  destinations: string[];
  includes: string[];
  excludes: string[];
  image: string;
  gallery: string[];
  faqs: { question: string; answer: string }[];
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string[];
  canonical: string;
  createdAt?: string;
  updatedAt?: string;
};

export type Testimonial = {
  id: string;
  name: string;
  trip: string;
  quote: string;
};

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
  category?: string;
};

export type BlogPost = {
  id?: string;
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  date: string;
  updatedAt: string;
  readTime: string;
  image: string;
  faqs: { question: string; answer: string }[];
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string[];
  canonical: string;
};

export type InfoPage = {
  slug: string;
  title: string;
  summary: string;
  sections: { heading: string; body: string }[];
};
