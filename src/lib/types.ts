export interface User {
  id: number;
  username: string;
  display_name: string;
  bio?: string;
  avatar_color: string;
  avatar_url?: string;
  cover_gradient?: string;
  badge?: string;
  verified: boolean | number;
  created_at?: number;
  unread_notifs?: number;
  unread_msgs?: number;
  followers_count?: number;
  following_count?: number;
  posts_count?: number;
  is_following?: boolean;
  following?: boolean;
}

export interface PollOption {
  idx: number;
  label: string;
  count: number;
}

export interface Poll {
  question: string;
  options: PollOption[];
  total_votes: number;
  user_vote: number | null;
}

export interface PostReaction {
  emoji: string;
  unified: string;
  count: number;
  reacted: boolean;
}

export interface Post {
  id: number;
  user_id: number;
  content: string;
  media_url: string;
  media_type: string;
  poll: Poll | null;
  reactions: PostReaction[];
  created_at: number;
  author: {
    id: number;
    username: string;
    display_name: string;
    avatar_color: string;
    avatar_url?: string;
    badge?: string;
    verified: boolean;
    following: boolean;
  };
  stats: {
    likes: number;
    comments: number;
    reposts: number;
  };
  viewer: {
    liked: boolean;
    reposted: boolean;
    bookmarked: boolean;
  };
}

export interface Comment {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: number;
  username: string;
  display_name: string;
  avatar_color: string;
  avatar_url?: string;
  verified: number | boolean;
}

export interface Story {
  id: number;
  user_id: number;
  caption: string;
  bg_gradient: string;
  media_url?: string;
  created_at: number;
  username: string;
  display_name: string;
  avatar_color: string;
  avatar_url?: string;
  verified: number | boolean;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  actor_id: number;
  type: string;
  post_id: number | null;
  text: string;
  is_read: number;
  created_at: number;
  actor_username: string;
  actor_name: string;
  actor_color: string;
  actor_avatar?: string;
}

export interface Conversation {
  id: number;
  username: string;
  display_name: string;
  avatar_color: string;
  avatar_url?: string;
  verified: number | boolean;
  last_message: string | null;
  last_time: number | null;
  unread_count: number;
}

export interface DirectMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read: number;
  created_at: number;
}

export interface ExploreData {
  trends: { tag: string; count: number }[];
  users: User[];
}
