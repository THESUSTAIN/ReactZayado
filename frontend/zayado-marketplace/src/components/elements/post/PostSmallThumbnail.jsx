import React from 'react';
import Link from 'next/link';
import dayjs from '~/utilities/dayjs';
import Image from 'next/image';
import { getStrapiImageURL } from '~/services/strapiServices/image/getStrapiImageService';

const PostSmallThumbnail = ({ post }) => {
    const thumbnailImage = post?.thumbnail ? (
        <Image
            src={getStrapiImageURL(post.thumbnail)}
            alt=""
            width={200}
            height={200}
            style={{ width: '100%', height: 'auto' }}
        />
    ) : (
        <img src="https://placehold.co/600x400" alt="" />
    );

    return (
        <article className="ps-post ps-post--small-thumbnail">
            <div className="ps-post__thumbnail">
                <Link
                    href={`/post/${post.id}`}
                    className="ps-post__overlay"
                />
                {thumbnailImage}
            </div>
            <div className="ps-post__content">
                <div className="ps-post__top">
                    <div className="ps-post__meta">Others</div>
                    <Link
                        href={`/post/${post.id}`}
                        className="ps-post__title">
                        {post.name}
                    </Link>
                    <p>
                        Lorem ipsum dolor sit amet, dolor siterim consectetur
                        adipiscing elit. Phasellus duio faucibus est sed…
                    </p>
                </div>
                <p>
                    {dayjs(post?.createdAt).format('ll')} by
                    <Link href={'/blog'}>Martfury</Link>
                </p>
            </div>
        </article>
    );
};

export default PostSmallThumbnail;
