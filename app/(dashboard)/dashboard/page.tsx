"use client";

import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { ProjectCard } from "@/islands/dashboard/project-card";
import { QuickActions } from "@/islands/dashboard/quick-actions";
import { ActivityFeed } from "@/islands/dashboard/activity-feed";
import { CreateProjectModal } from "@/islands/dashboard/create-project-modal";
import { ProjectInvitationsList } from "@/components/projects/project-invitations-list";
import { useEffect, useState } from "react";
import type { Project, Team, Activity } from "@prisma/client";
import Link from "next/link";
import { Loader2 } from "lucide-react";

type ProjectWithRelations = Project & {
    team?: {
        name: string;
        members: { id: string }[];
    } | null;
    _count?: {
        tasks: number;
    };
};

type ActivityWithProject = Activity & {
    project: {
        name: string;
    };
};

type TeamOption = {
    id: string;
    name: string;
};

async function readJson(response: Response): Promise<unknown> {
    try {
        return await response.json();
    } catch {
        return null;
    }
}

function getActivitiesList(data: unknown): ActivityWithProject[] | null {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return null;
    }
    const activities = (data as { activities?: unknown }).activities;
    return Array.isArray(activities) ? (activities as ActivityWithProject[]) : null;
}

export default function DashboardPage() {
    const { user, isLoading: authLoading } = useAuth();
    const [projects, setProjects] = useState<ProjectWithRelations[]>([]);
    const [activities, setActivities] = useState<ActivityWithProject[]>([]);
    const [teams, setTeams] = useState<TeamOption[]>([]);
    const [isLoadingData, setIsLoadingData] = useState(true);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            setIsLoadingData(false);
            return;
        }
        fetchData();
    }, [authLoading, user]);

    const fetchData = async () => {
        try {
            setIsLoadingData(true);
            const [projectsRes, activitiesRes, teamsRes] = await Promise.all([
                fetch("/api/projects"),
                fetch("/api/activities?limit=20"),
                fetch("/api/teams"),
            ]);

            let nextError = "";

            if (projectsRes.ok) {
                const projectsData = await readJson(projectsRes);
                if (Array.isArray(projectsData)) {
                    setProjects(projectsData as ProjectWithRelations[]);
                } else {
                    setProjects([]);
                    nextError = "Failed to load dashboard data";
                }
            }

            if (activitiesRes.ok) {
                const activitiesData = await readJson(activitiesRes);
                const activitiesList = getActivitiesList(activitiesData);
                if (activitiesList) {
                    setActivities(activitiesList);
                } else {
                    setActivities([]);
                    nextError = "Failed to load dashboard data";
                }
            }

            if (teamsRes.ok) {
                const teamsData = await readJson(teamsRes);
                if (Array.isArray(teamsData)) {
                    setTeams((teamsData as Team[]).map((t) => ({ id: t.id, name: t.name })));
                } else {
                    setTeams([]);
                    nextError = "Failed to load dashboard data";
                }
            }

            setError(nextError);
        } catch (err) {
            console.error("Error fetching data:", err);
            setError("Failed to load dashboard data");
        } finally {
            setIsLoadingData(false);
        }
    };

    const handleCreateProject = async (data: { name: string; description: string; teamId: string }) => {
        const response = await fetch("/api/projects", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || "Failed to create project");
        }

        const newProject = await response.json();
        setProjects([newProject, ...projects]);
    };

    if (authLoading || (user && isLoadingData)) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!user) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center p-6">
                <div className="text-center space-y-3">
                    <p className="text-muted-foreground">You are signed out.</p>
                    <Link href="/login" className="text-sm font-medium text-primary hover:underline">
                        Sign in
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto">
                <div className="mb-6 md:mb-8 flex items-start justify-between">
                    <div>
                        <h1 className="text-2xl md:text-3xl font-bold">Dashboard</h1>
                        <p className="text-muted-foreground mt-1 text-sm md:text-base">
                            Welcome back, {user?.name || user?.email}
                        </p>
                    </div>
                    <div className="pt-1">
                        <a
                            href="/dashboard/account"
                            className="text-sm text-muted-foreground hover:underline"
                        >
                            Account Settings
                        </a>
                    </div>
                </div>

                {error && (
                    <div className="mb-6 p-4 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-sm">
                        {error}
                    </div>
                )}

                <div className="grid gap-6 lg:grid-cols-3 mb-6">
                    <div className="lg:col-span-2 space-y-6">
                        <ProjectInvitationsList />

                        <div>
                            <h2 className="text-lg md:text-xl font-semibold mb-4">Your Projects</h2>
                            {projects.length === 0 ? (
                                <div className="text-center py-12 bg-card rounded-lg border border-dashed">
                                    <p className="text-muted-foreground mb-4">No projects yet</p>
                                    <Button onClick={() => setIsCreateModalOpen(true)}>
                                        Create Your First Project
                                    </Button>
                                </div>
                            ) : (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    {projects.map((project) => (
                                        <ProjectCard key={project.id} project={project} />
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="space-y-6">
                        <QuickActions onCreateProject={() => setIsCreateModalOpen(true)} />
                        <ActivityFeed activities={activities} />
                    </div>
                </div>

                <CreateProjectModal
                    open={isCreateModalOpen}
                    onOpenChange={setIsCreateModalOpen}
                    onSubmit={handleCreateProject}
                    teams={teams}
                />
            </div>
        </div>
    );
}
