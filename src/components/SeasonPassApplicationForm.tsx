import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";

const applicationSchema = z.object({
  coach_name: z.string().min(1, "Coach name is required").max(100, "Name must be less than 100 characters"),
  email: z.string().email("Invalid email address").max(255, "Email must be less than 255 characters"),
  team_name: z.string().min(1, "Team/Program name is required").max(200, "Name must be less than 200 characters"),
  level: z.enum(["HS Girls", "HS Boys", "Club", "College"], {
    required_error: "Please select a level",
  }),
  city_state: z.string().min(1, "City and State is required").max(100, "Must be less than 100 characters"),
  why_fluxpolo: z.string().max(500, "Must be less than 500 characters").optional(),
  phone_number: z.string().max(20, "Phone number must be less than 20 characters").optional(),
});

type ApplicationFormData = z.infer<typeof applicationSchema>;

export default function SeasonPassApplicationForm() {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
    reset,
  } = useForm<ApplicationFormData>({
    resolver: zodResolver(applicationSchema),
  });

  const level = watch("level");

  const onSubmit = async (data: ApplicationFormData) => {
    setIsSubmitting(true);
    
    try {
      const { error } = await supabase
        .from("season_pass_applications")
        .insert({
          coach_name: data.coach_name,
          email: data.email,
          team_name: data.team_name,
          level: data.level,
          city_state: data.city_state,
          why_fluxpolo: data.why_fluxpolo || null,
          phone_number: data.phone_number || null,
        });

      if (error) throw error;

      setIsSubmitted(true);
      toast.success("Application submitted successfully!");
    } catch (error) {
      console.error("Error submitting application:", error);
      toast.error("Failed to submit application. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNewApplication = () => {
    setIsSubmitted(false);
    reset();
  };

  if (isSubmitted) {
    return (
      <div className="max-w-3xl mx-auto" id="application-form">
        <Card className="bg-background">
          <CardContent className="p-8 text-center">
            <CheckCircle2 className="w-16 h-16 text-primary mx-auto mb-4" />
            <h3 className="text-2xl font-bold mb-4">Application Submitted Successfully</h3>
            <p className="text-lg text-muted-foreground mb-6">
              Thank you for applying. We will notify selected programs within 48 hours.
            </p>
            <Button variant="outline" onClick={handleNewApplication}>
              Submit Another Application
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto" id="application-form">
      <Card className="bg-background">
        <CardContent className="p-8">
          <h3 className="text-2xl font-bold mb-2 text-center">Apply for Winter Season Pass</h3>
          <p className="text-muted-foreground text-center mb-6">
            Fill out the form below to apply for the Winter Season Pass (Dec 1 – March 30)
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              {/* Coach Name */}
              <div className="space-y-2">
                <Label htmlFor="coach_name">
                  Coach Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="coach_name"
                  placeholder="John Smith"
                  {...register("coach_name")}
                  disabled={isSubmitting}
                />
                {errors.coach_name && (
                  <p className="text-sm text-destructive">{errors.coach_name.message}</p>
                )}
              </div>

              {/* Email */}
              <div className="space-y-2">
                <Label htmlFor="email">
                  Email <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="coach@school.edu"
                  {...register("email")}
                  disabled={isSubmitting}
                />
                {errors.email && (
                  <p className="text-sm text-destructive">{errors.email.message}</p>
                )}
              </div>

              {/* Team Name */}
              <div className="space-y-2">
                <Label htmlFor="team_name">
                  Team/Program Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="team_name"
                  placeholder="Lincoln High School Girls Water Polo"
                  {...register("team_name")}
                  disabled={isSubmitting}
                />
                {errors.team_name && (
                  <p className="text-sm text-destructive">{errors.team_name.message}</p>
                )}
              </div>

              {/* Level */}
              <div className="space-y-2">
                <Label htmlFor="level">
                  Level <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={level}
                  onValueChange={(value) => setValue("level", value as ApplicationFormData["level"])}
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="level">
                    <SelectValue placeholder="Select level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HS Girls">HS Girls</SelectItem>
                    <SelectItem value="HS Boys">HS Boys</SelectItem>
                    <SelectItem value="Club">Club</SelectItem>
                    <SelectItem value="College">College</SelectItem>
                  </SelectContent>
                </Select>
                {errors.level && (
                  <p className="text-sm text-destructive">{errors.level.message}</p>
                )}
              </div>

              {/* City and State */}
              <div className="space-y-2">
                <Label htmlFor="city_state">
                  City and State <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="city_state"
                  placeholder="Los Angeles, CA"
                  {...register("city_state")}
                  disabled={isSubmitting}
                />
                {errors.city_state && (
                  <p className="text-sm text-destructive">{errors.city_state.message}</p>
                )}
              </div>

              {/* Phone Number */}
              <div className="space-y-2">
                <Label htmlFor="phone_number">Phone Number</Label>
                <Input
                  id="phone_number"
                  type="tel"
                  placeholder="(555) 123-4567"
                  {...register("phone_number")}
                  disabled={isSubmitting}
                />
                {errors.phone_number && (
                  <p className="text-sm text-destructive">{errors.phone_number.message}</p>
                )}
              </div>
            </div>

            {/* Why FluxPolo */}
            <div className="space-y-2">
              <Label htmlFor="why_fluxpolo">
                Why do you want to try FluxPolo this season?
              </Label>
              <Textarea
                id="why_fluxpolo"
                placeholder="Tell us a bit about why you're interested in using FluxPolo..."
                rows={4}
                {...register("why_fluxpolo")}
                disabled={isSubmitting}
              />
              {errors.why_fluxpolo && (
                <p className="text-sm text-destructive">{errors.why_fluxpolo.message}</p>
              )}
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Submit Application"}
            </Button>

            <p className="text-xs text-center text-muted-foreground">
              By submitting this form, you agree to be contacted about the Winter Season Pass program.
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
