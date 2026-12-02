import type { MetadataRoute } from "next";
import {
  ALL_INSTITUTES,
  getCityExamCombos,
  getInstitutesByCityAndExam,
  isRichInstitute,
} from "@/lib/institutes";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const hubs = getCityExamCombos().filter(({ city, exam }) =>
    getInstitutesByCityAndExam(city, exam).some(isRichInstitute)
  );

  return [
    { url: `${SITE_URL}/` },
    ...hubs.map(({ city, exam }) => ({ url: `${SITE_URL}/coaching/${city}/${exam}` })),
    ...ALL_INSTITUTES.filter(isRichInstitute).map((inst) => ({
      url: `${SITE_URL}/institute/${inst.slug}`,
    })),
  ];
}
