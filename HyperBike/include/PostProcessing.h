#pragma once

#include "precomp.h"

class PostEffect
{
public:
    shared_ptr<sf::RenderImage> renderImage;
    shared_ptr<sf::Shader> shader;

    PostEffect(
    shared_ptr<sf::RenderImage> _renderImage,
    shared_ptr<sf::Shader> _shader
    )
    :
    renderImage(_renderImage),
    shader(_shader)
    {
    }
};

class PostProcessing
{
public:
    sf::Image imageHistory[12];
    int currentImageInHistory;

    vector<PostEffect> postEffects;

    sf::RenderImage postBlurImage;
    int motionBlurLevel;
    sf::Sprite currentSprite;


    PostProcessing();

    void run();
};

extern PostProcessing *postProcessing;
